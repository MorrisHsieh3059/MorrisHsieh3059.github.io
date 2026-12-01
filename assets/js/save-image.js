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
