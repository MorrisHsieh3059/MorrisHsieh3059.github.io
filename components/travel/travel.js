(function ($) {
	'use strict';

	var map = null;
	var markers = {};
	var travelData = null;
	var $hoverCard = null;
	var activeRouteLine = null;
	var defaultBounds = null;
	var defaultCenter = null;
	var defaultZoom = null;
	var activeTripId = null;
	// Set only by clicking a journey card. Hover cannot change or clear it.
	var lockedTripId = null;
	var hideCardTimer = null;
	var pinnedCityId = null;
	var CITY_TRIPS_PREVIEW = 5;

	var MAP_FLY_OPTS = { duration: 0.55 };
	var MAP_PAD = [36, 36];
	var TRIP_FOCUS_PAD = [24, 24];

	// Hover previews a journey only when none is locked. Click and tap lock
	// the camera on that journey until a different card is clicked. Touch
	// browsers emit a synthetic mouseenter after tap — ignore hover unless
	// the pointer can actually hover, or that event would fight the click.
	function finePointerHover() {
		return window.matchMedia &&
			window.matchMedia('(hover: hover) and (pointer: fine)').matches;
	}

	function formatDateRange(start, end) {
		var s = new Date(start + 'T00:00:00');
		var e = new Date(end + 'T00:00:00');
		var opts = { month: 'short', day: 'numeric', year: 'numeric' };
		if (start === end) {
			return s.toLocaleDateString('en-US', opts);
		}
		return s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
			' – ' + e.toLocaleDateString('en-US', opts);
	}

	function showHoverCard(html, isHome, interactive) {
		if (!$hoverCard) return;
		clearTimeout(hideCardTimer);
		$hoverCard.html(html);
		$hoverCard.toggleClass('home-card', !!isHome);
		$hoverCard.toggleClass('interactive', !!interactive);
		$hoverCard.addClass('visible');
	}

	function hideHoverCard() {
		clearTimeout(hideCardTimer);
		if ($hoverCard) {
			$hoverCard.removeClass('visible interactive');
		}
	}

	function scheduleHideHoverCard() {
		clearTimeout(hideCardTimer);
		hideCardTimer = setTimeout(function () {
			if ($hoverCard && !$hoverCard.is(':hover')) {
				hideHoverCard();
				if (!activeTripId) {
					Object.keys(markers).forEach(function (id) {
						if (!markers[id].isHome) {
							markers[id].el.classList.remove('highlight');
						}
					});
				}
			}
		}, 150);
	}

	function cityCardHtml(city, trips) {
		var sorted = (trips || []).slice().sort(function (a, b) {
			return b.startDate.localeCompare(a.startDate);
		});
		var visible = sorted.slice(0, CITY_TRIPS_PREVIEW);
		var hidden = sorted.slice(CITY_TRIPS_PREVIEW);
		var tripCount = city.visits || sorted.length;

		function tripItems(list) {
			return list.map(function (t) {
				return '<li>' + t.title + '</li>';
			}).join('');
		}

		var tripsHtml = '';
		if (sorted.length) {
			tripsHtml = '<p class="city-trips-label">Part of:</p>' +
				'<ul class="city-trips-list">' + tripItems(visible) + '</ul>';
			if (hidden.length) {
				tripsHtml += '<ul class="city-trips-list city-trips-more">' + tripItems(hidden) + '</ul>' +
					'<button type="button" class="city-trips-expand">Show ' + hidden.length + ' more</button>';
			}
		}

		return '<h5>' + city.city + (city.country ? ', ' + city.country : '') + '</h5>' +
			'<div class="meta"><i class="fas fa-map-marker-alt"></i> ' +
			tripCount + ' trip' + (tripCount === 1 ? '' : 's') + '</div>' +
			'<div class="meta"><i class="fas fa-calendar-alt"></i> ' +
			city.firstVisit + ' – ' + city.lastVisit + '</div>' +
			tripsHtml;
	}

	function maxCityVisits() {
		var max = 1;
		(travelData.cities || []).forEach(function (city) {
			if (city.visits > max) max = city.visits;
		});
		return max;
	}

	function visitHeatStyle(visits, maxVisits) {
		var t = maxVisits <= 1 ? 0.35 : (visits - 1) / (maxVisits - 1);
		var r = Math.round(255 - t * 64);
		var g = Math.round(224 - t * 170);
		var b = Math.round(130 - t * 118);
		var color = 'rgb(' + r + ',' + g + ',' + b + ')';
		var opacity = (0.3 + t * 0.55).toFixed(2);
		var core = 12;
		var glow = 28;
		return {
			core: core,
			glow: glow,
			color: color,
			opacity: opacity,
			outer: glow + 4
		};
	}

	function homeCardHtml(home) {
		var range = '';
		if (home.from && home.to) range = home.from + ' – ' + home.to;
		else if (home.to) range = 'until ' + home.to;
		else if (home.from) range = 'since ' + home.from;
		return '<h5>' + home.city + ' 🏠</h5>' +
			'<div class="meta">' + home.label + '</div>' +
			(range ? '<p>' + range + '</p>' : '');
	}

	function tripCardHtml(trip) {
		var route = formatRouteCities(trip);
		return '<h5>' + trip.title + '</h5>' +
			(route ? '<p style="margin-top:0.5rem;font-size:0.82rem;"><strong>Route:</strong> ' + route + '</p>' : '');
	}

	function formatRouteCities(trip) {
		var cities = trip.cities || [];
		return cities.join(' → ');
	}

	function renderTripCards() {
		var $panel = $('#travel-cards');
		$panel.empty();

		if (!travelData.trips.length) {
			$panel.append(
				'<div class="travel-notice">No trips parsed yet. Re-export Timeline from Google Maps ' +
				'(Your Timeline → Settings → Export) and run <code>npm run build-travel</code>.</div>'
			);
			return;
		}

		travelData.trips.forEach(function (trip) {
			var nCities = (trip.cities || []).length;
			var nCountries = (trip.countries || []).length;
			var $card = $('<div class="trip-card" data-trip-id="' + trip.id + '"></div>');
			$card.append('<h4>' + trip.title + '</h4>');
			$card.append(
				'<div class="trip-counts">' + nCities + ' ' + (nCities === 1 ? 'city' : 'cities') +
				' · ' + nCountries + ' ' + (nCountries === 1 ? 'region' : 'regions') + '</div>'
			);
			if (trip.cities && trip.cities.length) {
				$card.append('<div class="cities">' + formatRouteCities(trip) + '</div>');
			}
			$card.on('mouseenter', function () {
				if (!finePointerHover()) return;
				// A locked journey keeps the camera. CSS :hover is the card hint.
				if (lockedTripId) return;
				activeTripId = trip.id;
				hideHoverCard();
				highlightTrip(trip.id, true);
			});
			$card.on('mouseleave', function () {
				if (!finePointerHover()) return;
				if (lockedTripId) return;
				activeTripId = null;
				clearTripFocus();
			});
			$card.on('click', function () {
				// Re-click keeps the lock and does not refit over a pan or zoom.
				if (lockedTripId === trip.id) return;
				var alreadyFramed = !lockedTripId && activeTripId === trip.id;
				lockedTripId = trip.id;
				activeTripId = trip.id;
				pinnedCityId = null;
				hideHoverCard();
				highlightTrip(trip.id, !alreadyFramed);
			});
			$panel.append($card);
		});
	}

	var CONTINENT_ORDER = [
		'Asia', 'Europe', 'Africa', 'North America', 'South America', 'Oceania'
	];

	// Site country strings from travel.json. Russia is Europe (visits are
	// St. Petersburg). Unmapped names fall through to Other.
	var COUNTRY_CONTINENT = {
		'Canada': 'North America',
		'China': 'Asia',
		'Czech Republic': 'Europe',
		'Estonia': 'Europe',
		'Finland': 'Europe',
		'Ireland': 'Europe',
		'Italy': 'Europe',
		'Japan': 'Asia',
		'Lithuania': 'Europe',
		'Malaysia': 'Asia',
		'Morocco': 'Africa',
		'Norway': 'Europe',
		'Poland': 'Europe',
		'Russia': 'Europe',
		'Slovenia': 'Europe',
		'South Korea': 'Asia',
		'Spain': 'Europe',
		'Sweden': 'Europe',
		'Taiwan': 'Asia',
		'Hong Kong': 'Asia',
		'Macau': 'Asia',
		'United Kingdom': 'Europe',
		'United States': 'North America'
	};

	function escapeHtml(value) {
		return String(value)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	function nextIsoDate(iso) {
		var d = new Date(iso + 'T00:00:00');
		d.setDate(d.getDate() + 1);
		var month = d.getMonth() + 1;
		var day = d.getDate();
		return d.getFullYear() + '-' +
			(month < 10 ? '0' : '') + month + '-' +
			(day < 10 ? '0' : '') + day;
	}

	function tripYearStats() {
		var byYear = {};
		function yearRow(year) {
			if (!byYear[year]) byYear[year] = { year: year, trips: 0, days: 0 };
			return byYear[year];
		}
		(travelData.trips || []).forEach(function (trip) {
			if (!trip.startDate || !trip.endDate) return;
			yearRow(trip.startDate.slice(0, 4)).trips += 1;
			var cur = trip.startDate;
			while (cur <= trip.endDate) {
				yearRow(cur.slice(0, 4)).days += 1;
				cur = nextIsoDate(cur);
			}
		});
		return Object.keys(byYear).sort().reverse().map(function (year) {
			return byYear[year];
		});
	}

	function countryLastVisit() {
		var latest = {};
		(travelData.cities || []).forEach(function (city) {
			if (!city.country || city.country === 'Unknown' || !city.lastVisit) return;
			if (!latest[city.country] || city.lastVisit > latest[city.country]) {
				latest[city.country] = city.lastVisit;
			}
		});
		return latest;
	}

	function visitedCountries() {
		var latest = countryLastVisit();
		return Object.keys(latest).sort(function (a, b) {
			var diff = latest[b].localeCompare(latest[a]);
			if (diff) return diff;
			return a.localeCompare(b);
		});
	}

	function tipRowsHtml(rows) {
		return rows.map(function (row) {
			return '<span class="travel-stats-tip-row">' +
				'<strong>' + escapeHtml(row.label) + ':</strong> ' +
				escapeHtml(row.value) +
				'</span>';
		}).join('');
	}

	function continentRowsHtml(countries, formatValue) {
		var groups = {};
		countries.forEach(function (name) {
			var continent = COUNTRY_CONTINENT[name] || 'Other';
			if (!groups[continent]) groups[continent] = [];
			groups[continent].push(formatValue ? formatValue(name) : name);
		});
		return tipRowsHtml(CONTINENT_ORDER.concat(['Other']).reduce(function (rows, continent) {
			var list = groups[continent];
			if (list && list.length) {
				rows.push({ label: continent, value: list.join(', ') });
			}
			return rows;
		}, []));
	}

	function countriesTooltipHtml(countries) {
		return continentRowsHtml(countries);
	}

	function cityCountsByCountry() {
		var counts = {};
		(travelData.cities || []).forEach(function (city) {
			if (!city.country || city.country === 'Unknown') return;
			counts[city.country] = (counts[city.country] || 0) + 1;
		});
		return counts;
	}

	function citiesTooltipHtml(countries) {
		var counts = cityCountsByCountry();
		return continentRowsHtml(countries, function (name) {
			return name + ' (' + (counts[name] || 0) + ')';
		});
	}

	function tripsTooltipHtml(years) {
		return tipRowsHtml(years.filter(function (row) {
			return row.trips;
		}).map(function (row) {
			return { label: row.year, value: String(row.trips) };
		}));
	}

	function tripDaysTooltipHtml(years) {
		return tipRowsHtml(years.filter(function (row) {
			return row.days;
		}).map(function (row) {
			return {
				label: row.year,
				value: row.days + (row.days === 1 ? ' day' : ' days')
			};
		}));
	}

	function hoverStat(label, value, tipHtml, ariaLabel) {
		if (!tipHtml) return label + ': ' + value;
		return '<span class="travel-stats-item">' +
			'<span class="travel-stats-label">' +
				escapeHtml(label) +
				'<button type="button" class="travel-stats-info" aria-label="' +
					escapeHtml(ariaLabel || label) + '">' +
					'<i class="fas fa-info-circle" aria-hidden="true"></i>' +
				'</button>' +
				'<span class="travel-stats-tip" role="tooltip">' + tipHtml + '</span>' +
			'</span>' +
			': ' + value +
			'</span>';
	}

	function bindStatsTips() {
		var $root = $('#travel');
		$root.off('click.statsTip', '.travel-stats-info').on('click.statsTip', '.travel-stats-info', function (e) {
			e.preventDefault();
			e.stopPropagation();
			if (finePointerHover()) return;
			var $el = $(this);
			$root.find('.travel-stats-info').not($el).removeClass('is-open');
			$el.toggleClass('is-open');
		});
		$(document).off('click.statsTip').on('click.statsTip', function () {
			$root.find('.travel-stats-info').removeClass('is-open');
		});
	}

	function renderStats() {
		var s = travelData.stats || {};
		var years = tripYearStats();
		var countries = visitedCountries();
		$('#travel-stats').html(
			hoverStat('trips', s.totalTrips || 0, tripsTooltipHtml(years), 'Trips by year') +
			' | ' +
			hoverStat('trip days', s.totalTripDays || 0, tripDaysTooltipHtml(years), 'Trip days by year') +
			' | ' +
			hoverStat('cities', s.totalCities || 0, citiesTooltipHtml(countries), 'Cities by region') +
			' | ' +
			hoverStat('regions', s.totalCountries || countries.length || 0, countriesTooltipHtml(countries), 'Regions by continent')
		);
		bindStatsTips();
		if (travelData.sourceNote && !travelData.trips.length) {
			$('#travel-notice').text(travelData.sourceNote).show();
		} else {
			$('#travel-notice').hide();
		}
	}

	function homeBaseForTrip(trip) {
		var homes = travelData.homeBases || [];
		var start = trip.startDate;
		var match = null;

		homes.forEach(function (home) {
			var afterFrom = !home.from || start >= home.from;
			var beforeTo = !home.to || start <= home.to;
			if (afterFrom && beforeTo) match = home;
		});

		return match || homes[homes.length - 1] || homes[0] || null;
	}

	function latLngsFromTripWithBase(trip) {
		if (!trip) return [];

		var home = homeBaseForTrip(trip);
		var pts = [];

		if (home) {
			pts.push(L.latLng(home.lat, home.lng));
		}

		if (trip.route && trip.route.length) {
			trip.route.forEach(function (p) {
				pts.push(L.latLng(p.lat, p.lng));
			});
		} else {
			(trip.cityIds || []).forEach(function (id) {
				if (markers[id]) pts.push(markers[id].marker.getLatLng());
			});
		}

		if (home && pts.length > 1) {
			pts.push(L.latLng(home.lat, home.lng));
		}

		return pts;
	}

	function drawTripRoute(tripId) {
		clearRouteLine();
		var trip = (travelData.trips || []).find(function (t) { return t.id === tripId; });
		if (!trip || !map) return;

		var latlngs = latLngsFromTripWithBase(trip);
		if (latlngs.length < 2) return;

		activeRouteLine = L.polyline(latlngs, {
			color: '#303F9F',
			weight: 2,
			opacity: 0.75,
			dashArray: '6, 8'
		}).addTo(map);
	}

	function clearRouteLine() {
		if (activeRouteLine && map) {
			map.removeLayer(activeRouteLine);
			activeRouteLine = null;
		}
	}

	function tripFocusPoints(trip) {
		if (!trip) return [];

		var home = homeBaseForTrip(trip);
		var pts = [];

		if (home) {
			pts.push(L.latLng(home.lat, home.lng));
		}

		if (trip.route && trip.route.length) {
			trip.route.forEach(function (p) {
				pts.push(L.latLng(p.lat, p.lng));
			});
		} else {
			(trip.cityIds || []).forEach(function (id) {
				if (markers[id]) pts.push(markers[id].marker.getLatLng());
			});
		}

		return pts;
	}

	function maxZoomForBounds(bounds) {
		var sw = bounds.getSouthWest();
		var ne = bounds.getNorthEast();
		var latSpan = Math.abs(ne.lat - sw.lat);
		var lngSpan = Math.abs(ne.lng - sw.lng);
		var span = Math.max(latSpan, lngSpan);

		if (span < 1.5) return 13;
		if (span < 5) return 11;
		if (span < 15) return 9;
		if (span < 40) return 7;
		if (span < 90) return 5;
		return 4;
	}

	function fitMapToLatLngs(latlngs, maxZoom) {
		if (!map || !latlngs.length) return;

		if (latlngs.length === 1) {
			map.flyTo(latlngs[0], maxZoom || 9, MAP_FLY_OPTS);
			return;
		}

		var bounds = L.latLngBounds(latlngs);
		map.flyToBounds(bounds, $.extend({}, MAP_FLY_OPTS, {
			padding: MAP_PAD,
			maxZoom: maxZoom || maxZoomForBounds(bounds)
		}));
	}

	function fitMapToTrip(trip) {
		if (!map || !trip) return;

		var pts = tripFocusPoints(trip);
		if (!pts.length) return;

		if (pts.length === 1) {
			map.flyTo(pts[0], 11, MAP_FLY_OPTS);
			return;
		}

		var bounds = L.latLngBounds(pts);
		map.flyToBounds(bounds, $.extend({}, MAP_FLY_OPTS, {
			padding: TRIP_FOCUS_PAD,
			maxZoom: maxZoomForBounds(bounds)
		}));
	}

	function resetMapView() {
		if (!map) return;
		if (defaultBounds) {
			map.flyToBounds(defaultBounds, $.extend({}, MAP_FLY_OPTS, {
				padding: MAP_PAD,
				maxZoom: 5
			}));
		} else if (defaultCenter) {
			map.flyTo(defaultCenter, defaultZoom, MAP_FLY_OPTS);
		}
	}

	// fitMap is true only for a new preview or a newly locked card. Restoring
	// the route after a marker hover must not pull the camera back.
	function highlightTrip(tripId, fitMap) {
		clearHighlights();
		$('.trip-card[data-trip-id="' + tripId + '"]').addClass('active');

		var trip = (travelData.trips || []).find(function (t) { return t.id === tripId; });
		var tripCityIds = trip ? (trip.cityIds || []) : [];

		var home = homeBaseForTrip(trip);

		Object.keys(markers).forEach(function (id) {
			var m = markers[id];
			if (m.isHome) {
				if (home && id === home.id) {
					m.el.classList.add('highlight');
					m.el.classList.remove('dimmed');
				} else {
					m.el.classList.add('dimmed');
					m.el.classList.remove('highlight');
				}
				return;
			}
			if (tripCityIds.indexOf(id) >= 0) {
				m.el.classList.add('highlight');
				m.el.classList.remove('dimmed');
			} else {
				m.el.classList.add('dimmed');
				m.el.classList.remove('highlight');
			}
		});

		drawTripRoute(tripId);
		if (fitMap) fitMapToTrip(trip);
	}

	function restoreTripHighlight() {
		var id = lockedTripId || activeTripId;
		if (!id) return false;
		highlightTrip(id, false);
		return true;
	}

	function clearHighlights() {
		$('.trip-card').removeClass('active');
		Object.keys(markers).forEach(function (id) {
			markers[id].el.classList.remove('highlight', 'dimmed');
		});
		clearRouteLine();
	}

	function clearTripFocus() {
		if (lockedTripId) return;
		pinnedCityId = null;
		clearHighlights();
		hideHoverCard();
		resetMapView();
	}

	function initMap() {
		if (typeof L === 'undefined' || !window.TravelMaps) return;

		map = TravelMaps.createMap('travel-map').setView([30, 10], 2);

		if (window.TravelCountryLayer) {
			var visited = {};
			(travelData.homeBases || []).forEach(function (home) {
				if (home.country) visited[home.country] = true;
			});
			(travelData.cities || []).forEach(function (city) {
				if (city.country) visited[city.country] = true;
			});
			window.TravelCountryLayer.addTo(map, Object.keys(visited));
		}

		$hoverCard = $('#travel-hover-card');

		$hoverCard.off('mouseenter mouseleave click').on('mouseenter', function () {
			clearTimeout(hideCardTimer);
		}).on('mouseleave', function () {
			if (!finePointerHover()) return;
			if (pinnedCityId) return;
			hideHoverCard();
			if (!restoreTripHighlight()) {
				Object.keys(markers).forEach(function (id) {
					if (!markers[id].isHome) {
						markers[id].el.classList.remove('highlight');
					}
				});
			}
		}).on('click', '.city-trips-expand', function () {
			var $btn = $(this);
			$btn.siblings('.city-trips-more').addClass('visible');
			$btn.remove();
		});

		map.on('click', function () {
			if (finePointerHover()) return;
			pinnedCityId = null;
			hideHoverCard();
			if (!restoreTripHighlight()) clearHighlights();
		});

		(travelData.homeBases || []).forEach(function (home) {
			addMarker(home.id, home.lat, home.lng, true, home, null, 0, 1);
		});

		var maxVisits = maxCityVisits();

		(travelData.cities || []).forEach(function (city) {
			var trips = (travelData.trips || []).filter(function (t) {
				return t.cityIds && t.cityIds.indexOf(city.id) >= 0;
			});
			addMarker(city.id, city.lat, city.lng, false, city, trips, city.visits, maxVisits);
		});

		var latlngs = [];
		Object.keys(markers).forEach(function (id) {
			latlngs.push(markers[id].marker.getLatLng());
		});
		if (latlngs.length > 1) {
			defaultBounds = L.latLngBounds(latlngs);
			map.fitBounds(defaultBounds, { padding: MAP_PAD, maxZoom: 5 });
		} else if (latlngs.length === 1) {
			map.setView(latlngs[0], 4);
		}
		defaultCenter = map.getCenter();
		defaultZoom = map.getZoom();
	}

	function addMarker(id, lat, lng, isHome, data, trips, visitCount, maxVisits) {
		var html;
		var iconSize;
		var iconAnchor;

		if (isHome) {
			html = '<div class="dot"></div>';
			iconSize = [20, 20];
			iconAnchor = [10, 10];
		} else {
			var heat = visitHeatStyle(visitCount || 1, maxVisits || 1);
			html = '<div class="heat-spot" style="--heat-core:' + heat.core + 'px;--heat-glow:' +
				heat.glow + 'px;--heat-color:' + heat.color + ';--heat-opacity:' + heat.opacity + ';">' +
				'<span class="heat-glow"></span><span class="heat-core"></span></div>';
			iconSize = [heat.outer, heat.outer];
			iconAnchor = [heat.outer / 2, heat.outer / 2];
		}

		var icon = L.divIcon({
			className: 'travel-city-marker' + (isHome ? ' home' : ' heat'),
			html: html,
			iconSize: iconSize,
			iconAnchor: iconAnchor
		});

		var marker = L.marker([lat, lng], { icon: icon }).addTo(map);
		var el = marker.getElement();

		marker.on('mouseover', function () {
			if (!finePointerHover()) return;
			if (isHome) {
				showHoverCard(homeCardHtml(data), true, false);
			} else {
				showHoverCard(cityCardHtml(data, trips), false, true);
			}
			el.classList.add('highlight');
		});
		marker.on('mouseout', function () {
			if (!finePointerHover()) return;
			if (pinnedCityId === id) return;
			if (isHome) {
				hideHoverCard();
			} else {
				scheduleHideHoverCard();
			}
			restoreTripHighlight();
		});
		marker.on('click', function (e) {
			L.DomEvent.stopPropagation(e);
			// Desktop still opens the city card on hover. Tap pins it, and a
			// locked journey keeps its route and camera either way.
			if (finePointerHover()) return;
			if (pinnedCityId === id) {
				pinnedCityId = null;
				hideHoverCard();
				if (!restoreTripHighlight()) clearHighlights();
				return;
			}
			pinnedCityId = id;
			// A locked journey stays framed. The marker popup still opens.
			if (lockedTripId) {
				if (isHome) showHoverCard(homeCardHtml(data), true, true);
				else showHoverCard(cityCardHtml(data, trips), false, true);
				return;
			}
			$('#travel-cards .trip-card').removeClass('active');
			activeTripId = null;
			clearRouteLine();
			Object.keys(markers).forEach(function (mid) {
				markers[mid].el.classList.toggle('highlight', mid === id);
				markers[mid].el.classList.remove('dimmed');
			});
			if (isHome) {
				showHoverCard(homeCardHtml(data), true, true);
			} else {
				showHoverCard(cityCardHtml(data, trips), false, true);
			}
		});

		markers[id] = {
			marker: marker,
			el: el,
			isHome: isHome,
			tripIds: isHome ? [] : (data.tripIds || [])
		};
	}

	function loadTravel() {
		$.getJSON('data/travel.json').done(function (data) {
			travelData = data;
			renderStats();
			renderTripCards();
			initMap();
		}).fail(function () {
			$('#travel-cards').html('<div class="travel-notice">Could not load travel data.</div>');
		});
	}

	function showTravelTab(tab, guideCity) {
		if (tab === 'journal') tab = 'journey';
		if (tab !== 'journey' && tab !== 'hotels' && tab !== 'guide') return;

		$('.travel-tab-toggle').removeClass('active');
		$('.travel-tab-toggle[data-travel-tab="' + tab + '"]').addClass('active');
		$('.travel-panel').removeClass('active');
		$('.travel-panel[data-travel-panel="' + tab + '"]').addClass('active');

		if (tab === 'journey') {
			if ($('#travel-map').length && !travelData) {
				loadTravel();
			} else if (map) {
				map.invalidateSize();
			}
		} else if (tab === 'hotels') {
			if (window.HotelCollection) window.HotelCollection.show();
		} else if (window.TravelGuide) {
			window.TravelGuide.show(guideCity || '');
		}
	}

	function applyTravelRoute(route, meta) {
		if (!route || route.section !== 'travel') return;
		var tab = route.travelTab || 'journey';
		var delay = meta && meta.animated ? 1300 : 0;
		setTimeout(function () { showTravelTab(tab, route.guideCity || ''); }, delay);
	}

	bindStatsTips();

	$(document).on('site:route', function (e, route, meta) {
		applyTravelRoute(route, meta);
	});
	if (window.SiteRouter && $('#travel').hasClass('active')) {
		applyTravelRoute(window.SiteRouter.current(), { animated: false });
	}

}(jQuery));