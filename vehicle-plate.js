/* PS-04 Check Post Entry Terminal
 * vehicle-plate.js
 *
 * Turning a vehicle photograph or a video frame into a canvas the reader can
 * work on, a colour estimate, and a box the officer can drag when the plate
 * has to be pointed out by hand.
 *
 * Everything runs on the page. No upload, no service.
 */
(function (global) {
  'use strict';

  var MAX_EDGE = 1400;

  function loadImageFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ image: img, url: url }); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('That file could not be opened as an image.'));
      };
      img.src = url;
    });
  }

  // Pull one frame out of a video file. Browsers decode MP4/MOV/WebM locally,
  // so a short clip is enough for a still of the vehicle.
  function loadVideoFrame(file, atSecond) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      var done = false;

      function fail(message) {
        if (done) return;
        done = true;
        URL.revokeObjectURL(url);
        reject(new Error(message));
      }

      video.onerror = function () { fail('That video could not be decoded by this browser.'); };
      video.onloadeddata = function () {
        var t = Math.min(atSecond || 0.6, Math.max(0, (video.duration || 1) - 0.1));
        video.currentTime = t;
      };
      video.onseeked = function () {
        if (done) return;
        done = true;
        resolve({
          image: video,
          url: url,
          note: 'Frame at ' + video.currentTime.toFixed(1) + ' s of ' + (video.duration ? video.duration.toFixed(1) + ' s' : 'the clip')
        });
      };
      video.src = url;
    });
  }

  function fitCanvas(canvas, source) {
    var w = source.videoWidth || source.naturalWidth || source.width;
    var h = source.videoHeight || source.naturalHeight || source.height;
    var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    return { width: canvas.width, height: canvas.height };
  }

  function drawFrame(canvas, source, box) {
    var size = fitCanvas(canvas, source);
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, size.width, size.height);

    if (box) {
      ctx.save();
      ctx.strokeStyle = '#f0b429';
      ctx.lineWidth = Math.max(2, Math.round(size.width / 320));
      ctx.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      ctx.fillStyle = 'rgba(240,180,41,0.16)';
      ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      ctx.restore();
    }
    return size;
  }

  /* Colour estimate. Cheap and honest: a histogram over the middle of the
   * frame, labelled as an estimate in the interface, confirmed by the
   * officer before it is saved. */
  function estimateColour(canvas) {
    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d');
    var box = {
      x: Math.round(w * 0.22), y: Math.round(h * 0.18),
      w: Math.round(w * 0.56), h: Math.round(h * 0.46)
    };
    var data;
    try {
      data = ctx.getImageData(box.x, box.y, Math.max(1, box.w), Math.max(1, box.h)).data;
    } catch (e) {
      return null;
    }

    var buckets = {};
    var total = 0;
    for (var i = 0; i < data.length; i += 16) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var max = Math.max(r, g, b), min = Math.min(r, g, b);
      var v = max / 255;
      var s = max === 0 ? 0 : (max - min) / max;
      var key;
      if (s < 0.22 || v < 0.12) {
        if (v > 0.80) key = 'White';
        else if (v > 0.62) key = 'Silver';
        else if (v > 0.34) key = 'Grey';
        else key = 'Black';
      } else {
        var hue;
        if (max === r) hue = 60 * (((g - b) / (max - min)) % 6);
        else if (max === g) hue = 60 * (((b - r) / (max - min)) + 2);
        else hue = 60 * (((r - g) / (max - min)) + 4);
        if (hue < 0) hue += 360;
        if (hue < 18 || hue >= 340) key = 'Red';
        else if (hue < 42) key = v < 0.55 ? 'Brown' : 'Orange';
        else if (hue < 70) key = 'Yellow';
        else if (hue < 165) key = 'Green';
        else if (hue < 255) key = 'Blue';
        else key = 'Purple';
      }
      buckets[key] = (buckets[key] || 0) + 1;
      total += 1;
    }

    var best = null;
    Object.keys(buckets).forEach(function (k) {
      if (!best || buckets[k] > buckets[best]) best = k;
    });
    if (!best) return null;
    var share = buckets[best] / total;
    return { name: best, share: share, confident: share >= 0.34 };
  }

  /* Drag a box over the displayed frame. Returns canvas-pixel coordinates so
   * the reader gets exactly the region the officer drew. */
  function attachCropSelect(canvas, onSelect) {
    var drag = null;

    function point(event) {
      var rect = canvas.getBoundingClientRect();
      var x = (event.clientX - rect.left) * (canvas.width / rect.width);
      var y = (event.clientY - rect.top) * (canvas.height / rect.height);
      return {
        x: Math.max(0, Math.min(canvas.width, x)),
        y: Math.max(0, Math.min(canvas.height, y))
      };
    }

    canvas.addEventListener('pointerdown', function (event) {
      if (!canvas.dataset.active) return;
      drag = { start: point(event) };
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    canvas.addEventListener('pointermove', function (event) {
      if (!drag) return;
      var now = point(event);
      onSelect({
        x0: Math.round(Math.min(drag.start.x, now.x)),
        y0: Math.round(Math.min(drag.start.y, now.y)),
        x1: Math.round(Math.max(drag.start.x, now.x)),
        y1: Math.round(Math.max(drag.start.y, now.y)),
        live: true
      });
    });

    canvas.addEventListener('pointerup', function (event) {
      if (!drag) return;
      var now = point(event);
      var box = {
        x0: Math.round(Math.min(drag.start.x, now.x)),
        y0: Math.round(Math.min(drag.start.y, now.y)),
        x1: Math.round(Math.max(drag.start.x, now.x)),
        y1: Math.round(Math.max(drag.start.y, now.y))
      };
      drag = null;
      onSelect(box);
    });

    canvas.addEventListener('pointercancel', function () { drag = null; });
  }

  global.CP = global.CP || {};
  global.CP.vehicle = {
    loadImageFile: loadImageFile,
    loadVideoFrame: loadVideoFrame,
    drawFrame: drawFrame,
    estimateColour: estimateColour,
    attachCropSelect: attachCropSelect
  };
})(window);
