/* Save the active page as one tall PNG, using the same expanded layout as print. */
(function () {
	'use strict';

	var busy = false;
	var libPromise = null;

	function route() {
		return window.SiteRouter && SiteRouter.current ? SiteRouter.current() : null;
	}

	function fileName() {
		var current = route() || {};
		var day = document.querySelector('#guide-root .guide-day.is-active');
		var date = day && day.getAttribute('data-date');
		var city = current.guideCity || '';
		if (city && date) return city + '-' + date + '.png';
		if (city) return city + '.png';
		return 'guide.png';
	}

	function loadImage(url) {
		return new Promise(function (resolve, reject) {
			var img = new Image();
			img.onload = function () { resolve(img); };
			img.onerror = function () { reject(new Error('image')); };
			img.src = url;
		});
	}

	function fetchTile(src) {
		return fetch(src, { mode: 'cors', credentials: 'omit' }).then(function (res) {
			if (!res.ok) throw new Error('tile');
			return res.blob();
		}).then(function (blob) {
			var url = URL.createObjectURL(blob);
			return loadImage(url).then(function (img) {
				URL.revokeObjectURL(url);
				return img;
			}, function (err) {
				URL.revokeObjectURL(url);
				throw err;
			});
		});
	}

	/* Content box of the map, inside its border. Overlay positions are
	   measured from here so the bitmap lines up with the on-screen map. */
	function mapOrigin(mapEl) {
		var box = mapEl.getBoundingClientRect();
		return {
			left: box.left + mapEl.clientLeft,
			top: box.top + mapEl.clientTop
		};
	}

	/* Paint the live map into a bitmap the size of its content box. Tiles
	   are the ones on screen. The canvas clip keeps the route and markers
	   inside that box. Marker image shadows are not drawn. */
	function snapshotMap(mapEl) {
		if (!mapEl || !mapEl.clientWidth || !mapEl.clientHeight) return Promise.resolve(null);
		var w = mapEl.clientWidth;
		var h = mapEl.clientHeight;
		var scale = 2;
		var canvas = document.createElement('canvas');
		canvas.width = Math.round(w * scale);
		canvas.height = Math.round(h * scale);
		var ctx = canvas.getContext('2d');
		ctx.scale(scale, scale);
		ctx.fillStyle = '#d5d5d5';
		ctx.fillRect(0, 0, w, h);
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, w, h);
		ctx.clip();
		var origin = mapOrigin(mapEl);
		var tiles = mapEl.querySelectorAll('img.leaflet-tile');
		var jobs = [];
		var i;
		for (i = 0; i < tiles.length; i++) {
			(function (tile) {
				var src = tile.currentSrc || tile.getAttribute('src') || '';
				if (!src || src.indexOf('data:') === 0) return;
				var r = tile.getBoundingClientRect();
				var x = r.left - origin.left;
				var y = r.top - origin.top;
				if (x + r.width < 0 || y + r.height < 0 || x > w || y > h) return;
				jobs.push(fetchTile(src).then(function (img) {
					try { ctx.drawImage(img, x, y, r.width, r.height); } catch (e) {}
				}).catch(function () {}));
			})(tiles[i]);
		}
		return Promise.all(jobs).then(function () {
			return drawRoute(ctx, mapEl, origin);
		}).then(function () {
			drawMarkers(ctx, mapEl, origin);
			drawControls(ctx, mapEl, origin);
			ctx.restore();
			return canvas;
		});
	}

	function drawRoute(ctx, mapEl, origin) {
		var svg = mapEl.querySelector('.leaflet-overlay-pane svg');
		if (!svg) return Promise.resolve();
		var r = svg.getBoundingClientRect();
		if (!r.width || !r.height) return Promise.resolve();
		var clone = svg.cloneNode(true);
		/* The CSS transform is already in the element's box. Leaving it on
		   the serialized image would shift the route a second time. */
		clone.removeAttribute('style');
		clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
		var xml = new XMLSerializer().serializeToString(clone);
		var blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
		var url = URL.createObjectURL(blob);
		return loadImage(url).then(function (img) {
			URL.revokeObjectURL(url);
			ctx.drawImage(img, r.left - origin.left, r.top - origin.top, r.width, r.height);
		}).catch(function () {
			URL.revokeObjectURL(url);
		});
	}

	function drawMarkers(ctx, mapEl, origin) {
		var icons = mapEl.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon');
		var i;
		for (i = 0; i < icons.length; i++) {
			var el = icons[i];
			if (el.tagName === 'IMG') continue;
			var r = el.getBoundingClientRect();
			if (!r.width || !r.height) continue;
			var cs = window.getComputedStyle(el);
			var cx = (r.left - origin.left) + r.width / 2;
			var cy = (r.top - origin.top) + r.height / 2;
			var radius = Math.min(r.width, r.height) / 2;
			var line = parseFloat(cs.borderTopWidth) || 2;
			ctx.save();
			ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
			ctx.shadowBlur = 4;
			ctx.shadowOffsetY = 1;
			ctx.beginPath();
			ctx.arc(cx, cy, Math.max(1, radius - line / 2), 0, Math.PI * 2);
			ctx.fillStyle = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '#ffffff';
			ctx.fill();
			ctx.restore();
			ctx.beginPath();
			ctx.arc(cx, cy, Math.max(1, radius - line / 2), 0, Math.PI * 2);
			ctx.lineWidth = line;
			ctx.strokeStyle = cs.borderTopColor || '#303F9F';
			ctx.setLineDash(cs.borderTopStyle === 'dashed' ? [3, 2] : []);
			ctx.stroke();
			ctx.setLineDash([]);
			var span = el.querySelector('span');
			if (!span) continue;
			var ts = window.getComputedStyle(span);
			ctx.fillStyle = ts.color || '#303F9F';
			ctx.font = (ts.fontWeight || '700') + ' ' + (ts.fontSize || '12px') + ' ' + (ts.fontFamily || 'sans-serif');
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(span.textContent || '', cx, cy + 0.5);
		}
	}

	function roundRect(ctx, x, y, w, h, r) {
		var rr = Math.min(r, w / 2, h / 2);
		ctx.beginPath();
		ctx.moveTo(x + rr, y);
		ctx.arcTo(x + w, y, x + w, y + h, rr);
		ctx.arcTo(x + w, y + h, x, y + h, rr);
		ctx.arcTo(x, y + h, x, y, rr);
		ctx.arcTo(x, y, x + w, y, rr);
		ctx.closePath();
	}

	/* Zoom and the attribution are plain HTML. Drawn here so they sit on
	   the bitmap with the tiles, instead of being painted by html-to-image. */
	function drawControls(ctx, mapEl, origin) {
		var zoom = mapEl.querySelector('.leaflet-control-zoom');
		if (zoom) {
			var zr = zoom.getBoundingClientRect();
			var x = zr.left - origin.left;
			var y = zr.top - origin.top;
			var links = zoom.querySelectorAll('a');
			ctx.save();
			ctx.fillStyle = '#fff';
			roundRect(ctx, x, y, zr.width, zr.height, 4);
			ctx.fill();
			ctx.lineWidth = 2;
			ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
			roundRect(ctx, x + 1, y + 1, zr.width - 2, zr.height - 2, 3);
			ctx.stroke();
			if (links.length > 1) {
				var split = links[1].getBoundingClientRect().top - origin.top;
				ctx.beginPath();
				ctx.lineWidth = 1;
				ctx.strokeStyle = '#ccc';
				ctx.moveTo(x + 2, split);
				ctx.lineTo(x + zr.width - 2, split);
				ctx.stroke();
			}
			ctx.fillStyle = '#000';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			var i;
			for (i = 0; i < links.length; i++) {
				var lr = links[i].getBoundingClientRect();
				var ls = window.getComputedStyle(links[i]);
				ctx.font = ls.font;
				ctx.fillText((links[i].textContent || '').trim(), lr.left - origin.left + lr.width / 2, lr.top - origin.top + lr.height / 2);
			}
			ctx.restore();
		}
		var attr = mapEl.querySelector('.leaflet-control-attribution');
		if (!attr) return;
		var ar = attr.getBoundingClientRect();
		var ax = ar.left - origin.left;
		var ay = ar.top - origin.top;
		var as = window.getComputedStyle(attr);
		ctx.save();
		ctx.fillStyle = as.backgroundColor || 'rgba(255, 255, 255, 0.8)';
		ctx.fillRect(ax, ay, ar.width, ar.height);
		var flag = attr.querySelector('svg');
		if (flag) {
			var fr = flag.getBoundingClientRect();
			var fx = fr.left - origin.left;
			var fy = fr.top - origin.top;
			ctx.fillStyle = '#4C7BE1';
			ctx.fillRect(fx, fy, fr.width, fr.height * 0.5);
			ctx.fillStyle = '#FFD500';
			ctx.fillRect(fx, fy + fr.height * 0.5, fr.width, fr.height * 0.375);
			ctx.fillStyle = '#E0BC00';
			ctx.fillRect(fx, fy + fr.height * 0.875, fr.width, fr.height * 0.125);
		}
		var link = attr.querySelector('a');
		var bar = attr.querySelector('span');
		var lh = parseFloat(as.lineHeight) || 14;
		var pad = parseFloat(as.paddingLeft) || 5;
		var wrapped = ar.height > lh + 4;
		ctx.font = as.font;
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'left';
		if (link) {
			var lr = link.getBoundingClientRect();
			var name = (link.textContent || '').replace(/\s+/g, ' ').trim();
			ctx.fillStyle = window.getComputedStyle(link).color || '#0078a8';
			ctx.fillText(name, lr.left - origin.left + (flag ? flag.getBoundingClientRect().width + 3 : 0), lr.top - origin.top + lr.height / 2);
		}
		if (bar) {
			var br = bar.getBoundingClientRect();
			ctx.fillStyle = as.color || '#333';
			ctx.fillText('|', br.left - origin.left, br.top - origin.top + br.height / 2);
		}
		ctx.fillStyle = as.color || '#333';
		if (wrapped && bar) {
			var edge = bar.getBoundingClientRect();
			ctx.fillText('©', edge.right - origin.left + 3, edge.top - origin.top + edge.height / 2);
			ctx.fillText('OpenStreetMap', ax + pad, ay + lh + lh / 2);
		} else if (bar) {
			var edge = bar.getBoundingClientRect();
			ctx.fillText('© OpenStreetMap', edge.right - origin.left + 4, edge.top - origin.top + edge.height / 2);
		}
		ctx.restore();
	}

	function installMapShot(clone, dataUrl) {
		var map = clone.querySelector('#guide-map');
		if (!map) return;
		var shadows = clone.querySelectorAll('.leaflet-marker-shadow, img.leaflet-marker-icon');
		var i;
		for (i = shadows.length - 1; i >= 0; i--) shadows[i].remove();
		map.innerHTML = '';
		map.style.background = '#d5d5d5';
		map.style.overflow = 'hidden';
		if (!dataUrl) return;
		var img = document.createElement('img');
		img.alt = '';
		img.src = dataUrl;
		img.style.cssText = 'display:block;width:100%;height:100%;object-fit:fill;';
		map.appendChild(img);
	}

	function buildClone() {
		var live = document.querySelector('.main-content');
		var liveMap = document.querySelector('.guide-map-panel');
		var stage = document.createElement('div');
		stage.className = 'save-image-stage';
		stage.setAttribute('aria-hidden', 'true');
		var frame = document.createElement('div');
		frame.className = 'save-image-frame';
		var clone = live.cloneNode(true);
		clone.classList.add('is-exporting');
		clone.style.width = live.offsetWidth + 'px';
		var drop = clone.querySelectorAll('.save-image-btn, .menu, .menu-btn');
		var n;
		for (n = drop.length - 1; n >= 0; n--) drop[n].remove();
		if (liveMap) {
			var panel = clone.querySelector('.guide-map-panel');
			if (panel) {
				panel.style.setProperty('height', liveMap.offsetHeight + 'px', 'important');
				panel.style.setProperty('max-height', liveMap.offsetHeight + 'px', 'important');
			}
		}
		installMapShot(clone, null);
		frame.appendChild(clone);
		stage.appendChild(frame);
		document.body.appendChild(stage);
		return stage;
	}

	function loadLib() {
		if (window.htmlToImage && window.htmlToImage.toBlob) return Promise.resolve(window.htmlToImage);
		if (libPromise) return libPromise;
		libPromise = new Promise(function (resolve, reject) {
			var script = document.createElement('script');
			script.src = 'js/html-to-image.js';
			script.onload = function () {
				if (window.htmlToImage && window.htmlToImage.toBlob) resolve(window.htmlToImage);
				else reject(new Error('html-to-image missing'));
			};
			script.onerror = function () {
				libPromise = null;
				reject(new Error('html-to-image failed'));
			};
			document.body.appendChild(script);
		});
		return libPromise;
	}

	function paintMap(pageCanvas, frame, mapCanvas) {
		if (!pageCanvas || !mapCanvas) return;
		var mapEl = frame.querySelector('#guide-map');
		if (!mapEl) return;
		var fr = frame.getBoundingClientRect();
		var mr = mapEl.getBoundingClientRect();
		if (!mapEl.clientWidth || !mapEl.clientHeight) return;
		var sx = pageCanvas.width / frame.scrollWidth;
		var sy = pageCanvas.height / frame.scrollHeight;
		var x = (mr.left + mapEl.clientLeft - fr.left) * sx;
		var y = (mr.top + mapEl.clientTop - fr.top) * sy;
		var w = mapEl.clientWidth * sx;
		var h = mapEl.clientHeight * sy;
		var ctx = pageCanvas.getContext('2d');
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, w, h);
		ctx.clip();
		ctx.drawImage(mapCanvas, x, y, w, h);
		ctx.restore();
	}

	function render() {
		var stage = null;
		function cleanup() {
			document.documentElement.classList.remove('is-saving');
			if (stage && stage.parentNode) stage.remove();
		}
		var liveMap = document.querySelector('#guide-map');
		return Promise.all([snapshotMap(liveMap), loadLib()]).then(function (pair) {
			var mapCanvas = pair[0];
			var htmlToImage = pair[1];
			document.documentElement.classList.add('is-saving');
			stage = buildClone(null);
			var frame = stage.firstChild;
			return new Promise(function (resolve) {
				requestAnimationFrame(function () { requestAnimationFrame(resolve); });
			}).then(function () {
				return htmlToImage.toCanvas(frame, {
					pixelRatio: 2,
					backgroundColor: '#ffffff',
					cacheBust: false,
					imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
					width: frame.scrollWidth,
					height: frame.scrollHeight
				});
			}).then(function (pageCanvas) {
				paintMap(pageCanvas, frame, mapCanvas);
				return new Promise(function (resolve, reject) {
					pageCanvas.toBlob(function (blob) {
						if (blob) resolve(blob);
						else reject(new Error('png failed'));
					}, 'image/png');
				});
			});
		}).then(function (blob) {
			if (!blob) throw new Error('png failed');
			return blob;
		}).then(function (blob) {
			cleanup();
			return blob;
		}, function (err) {
			cleanup();
			throw err;
		});
	}

	function download(blob, name) {
		var url = URL.createObjectURL(blob);
		var link = document.createElement('a');
		link.href = url;
		link.download = name;
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
	}

	function shareOrSave(blob, name) {
		var file = new File([blob], name, { type: 'image/png' });
		if (navigator.canShare && navigator.canShare({ files: [file] })) {
			return navigator.share({ files: [file], title: name }).catch(function (err) {
				if (err && err.name === 'AbortError') return;
				download(blob, name);
			});
		}
		download(blob, name);
		return Promise.resolve();
	}

	function setBusy(button, on) {
		busy = on;
		if (!button) return;
		button.classList.toggle('is-busy', on);
		button.disabled = on;
		if (on) button.setAttribute('aria-busy', 'true');
		else button.removeAttribute('aria-busy');
	}

	document.addEventListener('click', function (event) {
		var button = event.target.closest && event.target.closest('.save-image-btn');
		if (!button) return;
		event.preventDefault();
		event.stopPropagation();
		if (busy) return;
		setBusy(button, true);
		button.classList.remove('is-error');
		render().then(function (blob) {
			return shareOrSave(blob, fileName());
		}).catch(function () {
			button.classList.add('is-error');
			setTimeout(function () { button.classList.remove('is-error'); }, 1600);
		}).then(function () {
			setBusy(button, false);
		});
	});

	window.SaveImage = {
		render: render,
		fileName: fileName
	};
}());
