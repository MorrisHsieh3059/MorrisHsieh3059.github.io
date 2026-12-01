/* Save the active page as one tall PNG, using the same expanded layout as print. */
(function () {
	'use strict';

	var btn = document.querySelector('.save-image-btn');
	if (!btn) return;

	var busy = false;
	var libPromise = null;

	function route() {
		return window.SiteRouter && SiteRouter.current ? SiteRouter.current() : null;
	}

	function allowed(current) {
		if (!current) return false;
		return current.section === 'about' ||
			current.section === 'resume' ||
			current.section === 'travel' ||
			current.section === 'dining' ||
			current.section === 'faith';
	}

	function sync() {
		if (allowed(route())) btn.removeAttribute('hidden');
		else btn.setAttribute('hidden', '');
	}

	function fileName() {
		var current = route() || {};
		if (current.section === 'travel' && (current.travelTab || 'journey') === 'guide' && current.guideCity) {
			var day = document.querySelector('#guide-root .guide-day.is-active');
			var date = day && day.getAttribute('data-date');
			if (date) return current.guideCity + '-' + date + '.png';
			return current.guideCity + '.png';
		}
		if (current.section === 'travel') {
			var tab = current.travelTab || 'journey';
			return (tab === 'journey' ? 'journey' : tab) + '.png';
		}
		if (current.section === 'dining') {
			var dining = current.diningTab || 'timeline';
			return dining === 'timeline' ? 'dining.png' : 'dining-' + dining + '.png';
		}
		if (current.section === 'faith') {
			var faith = current.faithTab || 'devotion';
			return faith === 'devotion' ? 'faith.png' : 'faith-' + faith + '.png';
		}
		return (current.section || 'page') + '.png';
	}

	function neutralMaps(root) {
		var tiles = root.querySelectorAll('.leaflet-tile-pane');
		var i;
		for (i = 0; i < tiles.length; i++) tiles[i].innerHTML = '';
		var boxes = root.querySelectorAll('.guide-map, #guide-map, #travel-map, #hotel-map, .travel-map-wrap, .hotel-map-wrap, .guide-map-panel');
		for (i = 0; i < boxes.length; i++) boxes[i].style.background = '#d5d5d5';
	}

	function buildClone() {
		var live = document.querySelector('.main-content');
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
		neutralMaps(clone);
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

	function render() {
		var stage = buildClone();
		var frame = stage.firstChild;
		document.documentElement.classList.add('is-saving');
		function cleanup() {
			document.documentElement.classList.remove('is-saving');
			if (stage.parentNode) stage.remove();
		}
		return loadLib().then(function (htmlToImage) {
			return new Promise(function (resolve) {
				requestAnimationFrame(function () { requestAnimationFrame(resolve); });
			}).then(function () {
				return htmlToImage.toBlob(frame, {
					pixelRatio: 2,
					backgroundColor: '#ffffff',
					cacheBust: false,
					imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
					width: frame.scrollWidth,
					height: frame.scrollHeight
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

	function setBusy(on) {
		busy = on;
		btn.classList.toggle('is-busy', on);
		btn.disabled = on;
		if (on) btn.setAttribute('aria-busy', 'true');
		else btn.removeAttribute('aria-busy');
	}

	btn.addEventListener('click', function (event) {
		event.preventDefault();
		event.stopPropagation();
		if (busy) return;
		setBusy(true);
		btn.classList.remove('is-error');
		render().then(function (blob) {
			return shareOrSave(blob, fileName());
		}).catch(function () {
			btn.classList.add('is-error');
			setTimeout(function () { btn.classList.remove('is-error'); }, 1600);
		}).then(function () {
			setBusy(false);
		});
	});

	document.addEventListener('site:route', sync);
	if (window.jQuery) jQuery(document).on('site:route', sync);
	sync();

	window.SaveImage = {
		render: render,
		fileName: fileName
	};
}());
