#!/usr/bin/env node
/**
 * Lint travel guide JSON against the rules in docs/travel-guide-design-spec.md.
 *
 * Findings listed in scripts/guide-lint-baseline.json are warnings (data that
 * already failed when the spec landed). Any other finding fails the process,
 * which fails `npm run build` and CI. Do not add baseline rows to hide a new
 * guide. Fix the JSON.
 *
 *   node scripts/lint-travel-guide.js
 *   node scripts/lint-travel-guide.js --write-baseline
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const guideDir = path.join(root, 'components', 'travel', 'data', 'guide');
const baselinePath = path.join(__dirname, 'guide-lint-baseline.json');

const CJK = /[\u3400-\u9FFF\uF900-\uFAFF\u3000-\u303F\uFF00-\uFFEF]/;
const STREET = /(?:\b(?:street|st\.?|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|drive|dr\.?|lane|ln\.?|highway|hwy\.?)\b|(?:straße|strasse|gasse|platz|allee|damm|ufer)\b|\brue\b)/i;
const EN_STRING_KEYS = new Set([
	'duration', 'frequency', 'line', 'direction', 'from', 'to', 'nativeName',
	'nameEn', 'area', 'weekday', 'place', 'depart', 'arrive', 'leave'
]);

function zhDuration(raw) {
	return String(raw)
		.replace(/(\d+)\s*h(?:\s*(\d+)\s*m\b)?/gi, function (_m, h, min) {
			return h + ' 小时' + (min ? ' ' + min + ' 分钟' : '');
		})
		.replace(/(\d+)\s*[–—-]\s*(\d+)\s*min\b/gi, '$1–$2 分钟')
		.replace(/(\d+)\s*min\b/gi, '$1 分钟');
}

function durationLeavesEnglish(raw) {
	return /[A-Za-z]{2,}/.test(zhDuration(raw));
}

function houseNumber(value) {
	return /(?<![\d.])\d{1,4}(?![\d])/.test(String(value));
}

function isStreetAddress(value) {
	const text = String(value || '');
	if (!text) return false;
	if (STREET.test(text) && houseNumber(text)) return true;
	if (/\d+\s*号/.test(text) && /[路街道巷]/.test(text)) return true;
	return false;
}

function isMapsValue(key, value) {
	if (typeof value !== 'string') return false;
	if (/google\.com\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl/i.test(value)) return true;
	return key === 'googleMaps' || key === 'mapsQuery' || key === 'mapQuery';
}

function queryText(value) {
	const text = String(value);
	if (!/^https?:/i.test(text)) return text;
	try {
		const url = new URL(text);
		return url.searchParams.get('query') || url.searchParams.get('q') || '';
	} catch (err) {
		return text;
	}
}

function isCoordQuery(value) {
	const text = String(value);
	if (/[?&](?:ll|sll|center|destination|origin)=[-+]?\d{1,3}\.\d+\s*,\s*[-+]?\d{1,3}\.\d+/i.test(text)) return true;
	if (/@[-+]?\d{1,3}\.\d+,[-+]?\d{1,3}\.\d+/.test(text)) return true;
	if (/!3d[-+]?\d{1,3}\.\d+!4d[-+]?\d{1,3}\.\d+/.test(text)) return true;
	const query = queryText(text).trim();
	return /^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(query);
}

function isAddressQuery(value) {
	if (isCoordQuery(value)) return true;
	const query = decodeURIComponent(queryText(value));
	const postals = query.match(/\b\d{4,5}\b/g) || [];
	if (postals.some(function (n) { return !/^20\d{2}$/.test(n); })) return true;
	if (/\b\d{3}\s\d{2}\b/.test(query)) return true;
	if (STREET.test(query)) return true;
	if (/\b\d{1,4}[a-zA-Z]?\s+[A-Z]/.test(query)) return true;
	if (/\s\d{1,4}[a-zA-Z]?,\s/.test(query)) return true;
	return false;
}

function englishVisible(key, parent) {
	if (!key || key === 'zh' || /Zh$/.test(key)) return false;
	if (key === 'en') return true;
	if (key === 'name') {
		if (!parent || typeof parent !== 'object') return false;
		if (parent.en || parent.nameEn) return false;
		return typeof parent.name === 'string';
	}
	if (key === 'note' || key === 'hours') return true;
	return EN_STRING_KEYS.has(key);
}

function blank(value) {
	return String(value == null ? '' : value).trim() === '';
}

function findingId(rule, file, jsonPath) {
	return crypto.createHash('sha1').update([rule, file, jsonPath].join('\n')).digest('hex').slice(0, 16);
}

function clip(value) {
	const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
	return text.length > 140 ? text.slice(0, 137) + '...' : text;
}

function selfTest() {
	const failures = [];
	function check(name, ok) {
		if (!ok) failures.push(name);
	}
	check('cjk', CJK.test('麦当劳') && !CJK.test("McDonald's, Page"));
	check('coord', isCoordQuery('https://www.google.com/maps/search/?api=1&query=36.9056,-111.4845'));
	check('coord-at', isCoordQuery('https://www.google.com/maps/@36.9,-111.4,17z'));
	check('place-query', !isAddressQuery('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent("McDonald's, Page, Arizona")));
	check('hotel-query', !isAddressQuery('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Waldorf Astoria Berlin')));
	check('street-query', isAddressQuery('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent("Bier's Ku'damm 195, 10707 Berlin")));
	check('euro-query', isAddressQuery('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Demel Kohlmarkt 14, 1010 Wien')));
	check('house-query', isAddressQuery('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Lotte New York Palace, 455 Madison, New York')));
	check('stop-hotel', !isStreetAddress('Waldorf Astoria Berlin'));
	check('stop-curry', !isStreetAddress('Curry 36 (Zoo station)'));
	check('stop-mcd', !isStreetAddress("McDonald's, Page"));
	check('stop-ave', isStreetAddress('1221 Sixth Ave tree tunnel'));
	check('stop-strasse', isStreetAddress('Café Bel Étage (Sacher Eck, Kärntner Straße 38)'));
	check('plain-duration', !durationLeavesEnglish('22 min') && !durationLeavesEnglish('1 h 5 m') && !durationLeavesEnglish('15–30 min'));
	check('note-duration', durationLeavesEnglish('66 min (baseline 59 min, +11%)'));
	return failures;
}

function lintValue(file, jsonPath, key, value, parent, findings) {
	if (typeof value === 'string') {
		if (englishVisible(key, parent) && !/^https?:\/\//i.test(value) && CJK.test(value)) {
			findings.push({
				rule: 'cjk-in-en',
				file: file,
				path: jsonPath,
				detail: clip(value)
			});
		}
		if (key === 'note' && /[A-Za-z\u3400-\u9FFF]/.test(value)) {
			findings.push({
				rule: 'missing-lang',
				file: file,
				path: jsonPath,
				detail: 'note is one string; give it en and zh. ' + clip(value)
			});
		}
		if (isMapsValue(key, value)) {
			if (isCoordQuery(value)) {
				findings.push({
					rule: 'map-query',
					file: file,
					path: jsonPath,
					detail: 'coordinates in the maps query. ' + clip(queryText(value) || value)
				});
			} else if (isAddressQuery(value)) {
				findings.push({
					rule: 'map-query',
					file: file,
					path: jsonPath,
					detail: 'address-style maps query. ' + clip(decodeURIComponent(queryText(value) || value))
				});
			} else if (/^https?:/i.test(value) && !queryText(value).trim()) {
				findings.push({
					rule: 'map-query',
					file: file,
					path: jsonPath,
					detail: 'maps URL has no place-name query'
				});
			}
		}
		return;
	}
	if (Array.isArray(value)) {
		value.forEach(function (item, index) {
			lintValue(file, jsonPath + '[' + index + ']', '', item, value, findings);
		});
		return;
	}
	if (!value || typeof value !== 'object') return;

	const keys = Object.keys(value);
	if (keys.indexOf('en') !== -1 || keys.indexOf('zh') !== -1) {
		const en = value.en;
		const zh = value.zh;
		const enIsText = en == null || typeof en === 'string';
		const zhIsText = zh == null || typeof zh === 'string';
		if (enIsText && zhIsText) {
			if (blank(en) || blank(zh)) {
				const missing = [];
				if (blank(en)) missing.push('en');
				if (blank(zh)) missing.push('zh');
				findings.push({
					rule: 'missing-lang',
					file: file,
					path: jsonPath,
					detail: 'missing ' + missing.join(' and ') + (blank(en) ? '' : ': ' + clip(en))
				});
			}
		}
	}

	if (typeof value.duration === 'string' && value.duration.trim() && durationLeavesEnglish(value.duration) && blank(value.durationZh)) {
		findings.push({
			rule: 'missing-lang',
			file: file,
			path: jsonPath + '.duration',
			detail: 'duration still has English after the Chinese rewrite and durationZh is empty. ' + clip(value.duration)
		});
	}
	if (typeof value.durationZh === 'string' && value.durationZh.trim() && blank(value.duration)) {
		findings.push({
			rule: 'missing-lang',
			file: file,
			path: jsonPath + '.durationZh',
			detail: 'durationZh has no English duration'
		});
	}

	if (typeof value.hoursZh === 'string' && value.hoursZh.trim()) {
		const hoursEn = value.hours && typeof value.hours === 'object' ? value.hours.en : (typeof value.hours === 'string' ? value.hours : value.hoursEn);
		const hoursZh = value.hours && typeof value.hours === 'object' ? value.hours.zh : '';
		if (CJK.test(value.hoursZh)) {
			if (blank(hoursEn) || CJK.test(hoursEn)) {
				findings.push({
					rule: 'missing-lang',
					file: file,
					path: jsonPath + '.hoursZh',
					detail: 'hours are Chinese only. ' + clip(value.hoursZh)
				});
			}
		} else if (blank(hoursZh) || !CJK.test(hoursZh)) {
			findings.push({
				rule: 'missing-lang',
				file: file,
				path: jsonPath + '.hoursZh',
				detail: 'hoursZh is English, so Chinese mode has no Chinese hours. ' + clip(value.hoursZh)
			});
		}
	}

	if (typeof value.name === 'string' && (value.nameEn != null || value.googleMaps || value.area || value.areaZh || value.hoursZh || value.distanceZh)) {
		if (blank(value.nameEn)) {
			findings.push({
				rule: 'missing-lang',
				file: file,
				path: jsonPath + '.nameEn',
				detail: 'backup name has no English nameEn. ' + clip(value.name)
			});
		}
		if (blank(value.name)) {
			findings.push({
				rule: 'missing-lang',
				file: file,
				path: jsonPath + '.name',
				detail: 'backup name has no Chinese name'
			});
		}
	}
	if ((typeof value.area === 'string' && value.area.trim()) || (typeof value.areaZh === 'string' && value.areaZh.trim())) {
		if (blank(value.area) || blank(value.areaZh)) {
			findings.push({
				rule: 'missing-lang',
				file: file,
				path: jsonPath + (blank(value.area) ? '.area' : '.areaZh'),
				detail: 'area is missing ' + (blank(value.area) ? 'en' : 'zh')
			});
		}
	}

	keys.forEach(function (childKey) {
		lintValue(file, jsonPath + '.' + childKey, childKey, value[childKey], value, findings);
	});
}

function stopAnchor(day, stop) {
	const name = stop && stop.name && typeof stop.name === 'object' ? stop.name.en : '';
	return (day && day.date ? day.date : '') + '|' + ((stop && stop.placeId) || name || '');
}

function lintStops(file, city, findings) {
	const hideStatus = city && city.statusBadges === false;
	(city.days || []).forEach(function (day, dayIndex) {
		(day.stops || []).forEach(function (stop, stopIndex) {
			const base = '$.days[' + dayIndex + '].stops[' + stopIndex + ']';
			const en = stop.name && typeof stop.name === 'object' ? stop.name.en : '';
			const zh = stop.name && typeof stop.name === 'object' ? stop.name.zh : '';
			[en, zh].forEach(function (label, index) {
				if (!isStreetAddress(label)) return;
				findings.push({
					rule: 'street-address',
					file: file,
					path: base + '.name.' + (index === 0 ? 'en' : 'zh'),
					detail: clip(label)
				});
			});
			if (!hideStatus && stop.status === 'confirmed') {
				findings.push({
					rule: 'confirmed-tag',
					file: file,
					path: base + '.status',
					detail: (en || stopAnchor(day, stop)) + ' renders Confirmed'
				});
			}
			(stop.backups || []).forEach(function (backup, backupIndex) {
				const backupPath = base + '.backups[' + backupIndex + ']';
				[backup.nameEn, backup.name].forEach(function (label, index) {
					if (!isStreetAddress(label)) return;
					findings.push({
						rule: 'street-address',
						file: file,
						path: backupPath + (index === 0 ? '.nameEn' : '.name'),
						detail: clip(label)
					});
				});
			});
		});
	});
}

function lintFile(file, data, findings) {
	lintValue(file, '$', '', data, null, findings);
	if (data && Array.isArray(data.days)) lintStops(file, data, findings);
}

function lintAll() {
	const findings = [];
	if (!fs.existsSync(guideDir)) {
		findings.push({ rule: 'missing-lang', file: 'guide/', path: '$', detail: 'guide directory is missing' });
		return findings;
	}
	const names = fs.readdirSync(guideDir).filter(function (name) { return name.endsWith('.json'); }).sort();
	names.forEach(function (name) {
		const full = path.join(guideDir, name);
		let data;
		try {
			data = JSON.parse(fs.readFileSync(full, 'utf8'));
		} catch (err) {
			findings.push({ rule: 'missing-lang', file: name, path: '$', detail: 'invalid JSON: ' + err.message });
			return;
		}
		lintFile(name, data, findings);
	});
	findings.forEach(function (item) {
		item.id = findingId(item.rule, item.file, item.path);
	});
	findings.sort(function (a, b) {
		return (a.rule + a.file + a.path).localeCompare(b.rule + b.file + b.path);
	});
	return findings;
}

function loadBaseline() {
	if (!fs.existsSync(baselinePath)) return [];
	const parsed = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
	return Array.isArray(parsed) ? parsed : (parsed.findings || []);
}

function writeBaseline(findings) {
	const body = {
		note: 'Grandfathered travel-guide lint findings. Warnings only. Do not add rows to silence a new guide; fix the JSON. A row that no longer matches is ignored.',
		findings: findings.map(function (item) {
			return { id: item.id, rule: item.rule, file: item.file, path: item.path, detail: item.detail };
		})
	};
	fs.writeFileSync(baselinePath, JSON.stringify(body, null, 2) + '\n');
}

function printGroup(label, items) {
	if (!items.length) return;
	const byRule = new Map();
	items.forEach(function (item) {
		if (!byRule.has(item.rule)) byRule.set(item.rule, []);
		byRule.get(item.rule).push(item);
	});
	console.log(label + ': ' + items.length);
	Array.from(byRule.keys()).sort().forEach(function (rule) {
		const group = byRule.get(rule);
		console.log('  ' + rule + ' (' + group.length + ')');
		group.forEach(function (item) {
			console.log('    ' + item.file + ' ' + item.path);
			console.log('      ' + item.detail);
		});
	});
}

function main() {
	const failed = selfTest();
	if (failed.length) {
		console.error('lint-travel-guide self-test failed: ' + failed.join(', '));
		process.exit(1);
	}
	const findings = lintAll();
	if (process.argv.indexOf('--write-baseline') !== -1) {
		writeBaseline(findings);
		console.log('Wrote ' + findings.length + ' grandfathered findings to ' + path.relative(root, baselinePath));
		return;
	}
	const baseline = loadBaseline();
	const known = new Set(baseline.map(function (item) { return item.id; }));
	const seen = new Set(findings.map(function (item) { return item.id; }));
	const warnings = [];
	const errors = [];
	findings.forEach(function (item) {
		if (known.has(item.id)) warnings.push(item);
		else errors.push(item);
	});
	const stale = baseline.filter(function (item) { return item && item.id && !seen.has(item.id); });
	console.log('travel guide lint: ' + errors.length + ' error' + (errors.length === 1 ? '' : 's') + ', ' + warnings.length + ' warning' + (warnings.length === 1 ? '' : 's'));
	printGroup('errors', errors);
	printGroup('warnings', warnings);
	if (stale.length) console.log('stale baseline rows (no longer found): ' + stale.length);
	if (errors.length) process.exit(1);
}

main();
