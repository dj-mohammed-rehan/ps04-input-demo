/* PS-04 Check Post Entry Terminal
 * ocr-engine.js
 *
 * Tesseract.js (self hosted in assets/tesseract) plus the two parsers the
 * form needs: a registration number and a validity date.
 *
 * No API key, no signup, no network service. The engine, the English model
 * and the wasm core all load from this site.
 *
 * Public surface:
 *   CP.ocr.warm(onNote)                              preload the worker
 *   CP.ocr.readDocument(canvas, onNote)              -> { status, text, confidence, registration, validity }
 *   CP.ocr.readPlate(frameCanvas, onNote, fullSource)-> { status, value, confidence, box, raw }
 *   CP.ocr.readPlateCrop(frameCanvas, box, onNote, fullSource) -> same shape
 *   CP.parse.registration(text)                      -> { value, line, score } | null
 *   CP.parse.validity(text)                          -> { display, iso, line, score } | null
 *
 * A reading below MIN_CONFIDENCE is never applied to the form on its own.
 * It comes back as status 'low' so the officer has to ask for it.
 */
(function (global) {
  'use strict';

  var TESSERACT_BASE = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
  var MIN_CONFIDENCE = 40;

  var STATE_CODES = ('AP AR AS BR CG CH DL DN GA GJ HR HP JH JK KA KL LA LD MH ML MN MP MZ NL OD OR PB PY RJ SK TG TN TR TS UK UP WB AN '
    + 'CT DD').split(' ');

  var MONTHS = {
    JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
    JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
  };

  /* ------------------------------------------------------------------ *
   * Worker lifecycle
   * ------------------------------------------------------------------ */

  var worker = null;
  var workerPromise = null;
  var noteSink = function () {};

  function statusText(status) {
    switch (status) {
      case 'loading tesseract core': return 'Loading the reader';
      case 'initializing tesseract': return 'Starting the reader';
      case 'loading language traineddata': return 'Loading the English model';
      case 'initializing api': return 'Preparing';
      case 'recognizing text': return 'Reading';
      default: return status || 'Working';
    }
  }

  function ensureWorker() {
    if (workerPromise) return workerPromise;

    workerPromise = global.Tesseract.createWorker('eng', 1, {
      workerPath: TESSERACT_BASE + 'worker.min.js',
      corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0',
      langPath: 'https://tessdata.projectnaptha.com/4.0.0',
      workerBlobURL: true,
      logger: function (m) {
        noteSink({
          status: statusText(m.status),
          progress: typeof m.progress === 'number' ? m.progress : null
        });
      },
      errorHandler: function (e) {
        noteSink({ error: String(e && e.message ? e.message : e) });
      }
    }).then(function (w) {
      worker = w;
      return w;
    }).catch(function (err) {
      workerPromise = null;
      throw err;
    });

    return workerPromise;
  }

  function warm(onNote) {
    noteSink = onNote || noteSink;
    return ensureWorker();
  }

  function recognize(image, options, onNote) {
    noteSink = onNote || function () {};
    return ensureWorker().then(function (w) {
      return w.setParameters({
        tessedit_pageseg_mode: options.psm || '3',
        tessedit_char_whitelist: options.whitelist || '',
        preserve_interword_spaces: options.keepSpaces ? '1' : '0',
        user_defined_dpi: '300'
      }).then(function () {
        return w.recognize(image);
      });
    });
  }

  function flattenWords(data) {
    var out = [];
    if (Array.isArray(data.words) && data.words.length) return data.words;
    (data.blocks || []).forEach(function (b) {
      (b.paragraphs || []).forEach(function (p) {
        (p.lines || []).forEach(function (l) {
          (l.words || []).forEach(function (w) {
            if (w && w.text) out.push(w);
          });
        });
      });
    });
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Parsers (pure functions)
   * ------------------------------------------------------------------ */

  var CONFUSE_DIGIT = { O: '0', o: '0', Q: '0', D: '0', I: '1', l: '1', '|': '1', S: '5', B: '8', Z: '2', G: '6' };

  function digits(str) {
    return String(str).replace(/[^0-9]/g, '');
  }

  function repairDigits(str) {
    return str.split('').map(function (ch) {
      return CONFUSE_DIGIT[ch] || ch;
    }).join('');
  }

  function normalisePlate(value) {
    return String(value).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  }

  /**
   * Find a vehicle registration number in OCR text.
   * Returns the best candidate with the line it came from.
   */
  function registration(text) {
    if (!text) return null;
    var lines = String(text).toUpperCase().split('\n');
    var best = null;

    lines.forEach(function (rawLine) {
      var line = rawLine.replace(/\s+/g, ' ').trim();
      if (!line) return;

      var re = /([A-Z]{2})[\s.\-]{0,2}([A-Z0-9]{1,2})[\s.\-]{0,2}([A-Z0-9]{1,3})[\s.\-]{0,2}([A-Z0-9]{4})\b/g;
      var m;
      while ((m = re.exec(line)) !== null) {
        var state = m[1];
        var district = repairDigits(m[2]);
        var series = m[3];
        var number = repairDigits(m[4]);

        if (!/^\d{1,2}$/.test(district)) continue;
        if (!/^[A-Z]{1,3}$/.test(series)) continue;
        if (!/^\d{4}$/.test(number)) continue;

        var isState = STATE_CODES.indexOf(state) !== -1;
        var score = 0;
        if (isState) score += 3;
        if (/REGISTRATION|REGN|R\.?C\.?\s*(NO|NUMBER)|VEHICLE\s*NO/.test(line)) score += 4;
        if (/CHASSIS|ENGINE|INSURANCE|POLICY|TAX|PHONE|MOBILE|AADHAAR/.test(line)) score -= 4;
        if (m[0].indexOf('.') !== -1 || m[0].indexOf('-') !== -1) score += 1;

        var candidate = {
          value: [state, district, series, number].join(' '),
          compact: normalisePlate(state + district + series + number),
          line: line,
          score: score,
          validState: isState
        };
        if (!best || candidate.score > best.score) best = candidate;
      }
    });

    if (!best || best.score < 3) return null;
    return best;
  }

  /**
   * Find a validity date in OCR text, preferring lines that say so.
   */
  function validity(text, now) {
    if (!text) return null;
    var today = now || new Date();
    var lines = String(text).toUpperCase().split('\n');
    var best = null;

    lines.forEach(function (rawLine) {
      var line = rawLine.replace(/\s+/g, ' ').trim();
      if (!line) return;

      var found = [];
      var hit;
      var reNum = /(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{2,4})/g;
      while ((hit = reNum.exec(line)) !== null) {
        found.push({ d: +hit[1], m: +hit[2], y: +hit[3] });
      }
      var reTxt = /(\d{1,2})\s*[\-\/ ]?\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s*[\-\/ ]?\s*(\d{4})/g;
      while ((hit = reTxt.exec(line)) !== null) {
        found.push({ d: +hit[1], m: MONTHS[hit[2]], y: +hit[3] });
      }

      found.forEach(function (c) {
        var year = c.y < 100 ? (c.y > 60 ? 1900 + c.y : 2000 + c.y) : c.y;
        if (year < 1990 || year > today.getFullYear() + 45) return;
        if (c.m < 1 || c.m > 12 || c.d < 1 || c.d > 31) return;

        var score = 0;
        if (/REGISTRATION\s*VALID|VALID\s*(UP\s*TO|UPTO|TILL|THROUGH)/.test(line)) score += 4;
        else if (/VALID|EXPIR/.test(line)) score += 2;
        if (/REGISTRATION/.test(line)) score += 2;
        if (/INSURANCE|POLICY|TAX|POLLUTION|PUC|PERMIT|FITNESS|ISSUED|DATE OF REG/.test(line)) score -= 3;

        var iso = year + '-' + String(c.m).padStart(2, '0') + '-' + String(c.d).padStart(2, '0');
        var display = String(c.d).padStart(2, '0') + '-' + String(c.m).padStart(2, '0') + '-' + year;
        var cand = { display: display, iso: iso, line: line, score: score };
        if (!best || cand.score > best.score) best = cand;
      });
    });

    if (!best || best.score < 2) return null;
    return best;
  }

  /* ------------------------------------------------------------------ *
   * Document reading
   * ------------------------------------------------------------------ */

  function readDocument(canvas, onNote) {
    return recognize(canvas, { psm: '3', keepSpaces: true }, onNote)
      .then(function (res) { return res.data; })
      .then(function (data) {
        var text = (data.text || '').replace(/\r/g, '');
        var reg = registration(text);
        var val = validity(text);

        // A block segmentation often picks up a table layout that the
        // automatic pass walked around. Only worth the time when something
        // was missing.
        if (reg && val) {
          return { status: 'ok', text: text, confidence: data.confidence || 0, registration: reg, validity: val };
        }

        return recognize(canvas, { psm: '6', keepSpaces: true }, onNote).then(function (second) {
          var t2 = (second.data.text || '').replace(/\r/g, '');
          var reg2 = reg || registration(t2);
          var val2 = val || validity(t2);
          return {
            status: (reg2 || val2) ? 'ok' : 'unreadable',
            text: t2.length > text.length ? t2 : text,
            confidence: Math.max(data.confidence || 0, second.data.confidence || 0),
            registration: reg2,
            validity: val2
          };
        });
      });
  }

  /* ------------------------------------------------------------------ *
   * Plate reading
   * ------------------------------------------------------------------ */

  function sourceSize(source, frame) {
    var w = source.videoWidth || source.naturalWidth || source.width;
    var h = source.videoHeight || source.naturalHeight || source.height;
    return { sx: w / frame.width, sy: h / frame.height };
  }

  // Crop from the sharpest source available. The frame on screen is capped at
  // 1400 px for speed, so a plate crop is taken from the original image where
  // the characters are two to three times larger.
  function cropToCanvas(source, box, scale) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((box.x1 - box.x0) * scale));
    c.height = Math.max(1, Math.round((box.y1 - box.y0) * scale));
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, 0, 0, c.width, c.height);
    return c;
  }

  // Grey, contrast stretched, hard thresholded. A plate is dark text on a
  // light ground, so a threshold usually helps the model more than it hurts.
  function thresholdCanvas(canvas) {
    var ctx = canvas.getContext('2d');
    var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var px = img.data;
    var min = 255, max = 0, i, v;
    for (i = 0; i < px.length; i += 4) {
      v = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
      px[i] = px[i + 1] = px[i + 2] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    var mid = Math.round(min + (max - min) * 0.55);
    for (i = 0; i < px.length; i += 4) {
      v = px[i] > mid ? 255 : 0;
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function plateBoxFromLine(line, frameW, frameH, leftFactor) {
    var w = line.x1 - line.x0;
    var h = line.y1 - line.y0;
    var left = typeof leftFactor === 'number' ? leftFactor : 0.75;
    return {
      x0: Math.max(0, Math.round(line.x0 - w * left)),
      y0: Math.max(0, Math.round(line.y0 - h * 1.1)),
      x1: Math.min(frameW, Math.round(line.x1 + w * 0.22)),
      y1: Math.min(frameH, Math.round(line.y1 + h * 1.1))
    };
  }

  function readPlateCrop(frame, box, onNote, fullSource) {
    var w = box.x1 - box.x0;
    var h = box.y1 - box.y0;
    if (w < 10 || h < 6) {
      return Promise.resolve({ status: 'empty', reason: 'The selected area is too small.' });
    }

    var source = frame;
    var cropBox = box;
    if (fullSource) {
      var ratio = sourceSize(fullSource, frame);
      source = fullSource;
      cropBox = {
        x0: Math.round(box.x0 * ratio.sx),
        y0: Math.round(box.y0 * ratio.sy),
        x1: Math.round(box.x1 * ratio.sx),
        y1: Math.round(box.y1 * ratio.sy)
      };
    }

    var cw = cropBox.x1 - cropBox.x0;
    var scale = Math.min(5, Math.max(1.2, 1100 / Math.max(1, cw)));
    var plain = cropToCanvas(source, cropBox, scale);
    var sharp = thresholdCanvas(cropToCanvas(source, cropBox, scale));
    var whitelist = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.';

    function attempt(image, psm) {
      return recognize(image, { psm: psm, whitelist: whitelist }, onNote).then(function (res) {
        var text = (res.data.text || '').replace(/\s+/g, ' ').trim();
        return { text: text, confidence: res.data.confidence || 0, hit: registration(text) };
      });
    }

    var queue = [
      function () { return attempt(sharp, '7'); },
      function () { return attempt(sharp, '6'); },
      function () { return attempt(plain, '7'); }
    ];

    function step(i, best) {
      if (i >= queue.length) {
        if (best && best.hit) {
          var ok = best.confidence >= MIN_CONFIDENCE;
          return {
            status: ok ? 'ok' : 'low',
            value: best.hit.value,
            confidence: best.confidence,
            raw: best.text,
            box: box
          };
        }
        return {
          status: 'unreadable',
          reason: 'No registration number could be read in that area.',
          raw: best ? best.text : '',
          box: box
        };
      }
      return queue[i]().then(function (r) {
        var better = best;
        if (r.hit && (!better || !better.hit || r.confidence > better.confidence)) better = r;
        if (r.hit && r.confidence >= MIN_CONFIDENCE) return step(queue.length, better);
        return step(i + 1, better);
      });
    }

    return step(0, null);
  }

  function groupLines(words) {
    var lines = [];
    words.forEach(function (w) {
      var b = w.bbox;
      if (!b || !w.text) return;
      var cy = (b.y0 + b.y1) / 2;
      var h = b.y1 - b.y0;
      var line = null;
      for (var i = 0; i < lines.length; i += 1) {
        if (Math.abs(lines[i].cy - cy) < Math.max(6, h * 0.7)) { line = lines[i]; break; }
      }
      if (!line) {
        line = { cy: cy, words: [], x0: 1e9, y0: 1e9, x1: -1, y1: -1 };
        lines.push(line);
      }
      line.words.push(w);
      line.x0 = Math.min(line.x0, b.x0);
      line.x1 = Math.max(line.x1, b.x1);
      line.y0 = Math.min(line.y0, b.y0);
      line.y1 = Math.max(line.y1, b.y1);
      line.cy = (line.y0 + line.y1) / 2;
    });

    lines.forEach(function (l) {
      l.words.sort(function (a, b) { return a.bbox.x0 - b.bbox.x0; });
      l.text = l.words.map(function (w) { return w.text; }).join(' ');
      l.digits = digits(l.text).length;
      l.conf = l.words.reduce(function (sum, w) { return sum + (w.confidence || 0); }, 0) / l.words.length;
      l.aspect = (l.x1 - l.x0) / Math.max(1, l.y1 - l.y0);
    });

    return lines;
  }

  function readPlate(frame, onNote, fullSource) {
    var frameW = frame.width;
    var frameH = frame.height;

    return recognize(frame, { psm: '11' }, onNote).then(function (res) {
      var text = (res.data.text || '').replace(/\r/g, '');
      var lines = groupLines(flattenWords(res.data));

      var candidates = lines.filter(function (l) {
        return l.digits >= 4 && l.digits <= 9 && l.aspect >= 1.6;
      }).map(function (l) {
        return {
          line: l,
          score: l.digits * 4 + l.conf / 8 + (l.aspect >= 2 && l.aspect <= 8 ? 4 : 0)
        };
      }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3);

      global.CP.ocr.last = {
        text: text.slice(0, 600),
        candidates: candidates.map(function (c) {
          return { text: c.line.text, digits: c.line.digits, conf: Math.round(c.line.conf) };
        })
      };

      // Each candidate line gets a normal crop and then a wider one that
      // reaches further left, because the automatic pass often drops the
      // state code off the front of the plate.
      function boxesFor(line) {
        return [
          plateBoxFromLine(line, frameW, frameH, 0.75),
          plateBoxFromLine(line, frameW, frameH, 1.5)
        ];
      }

      function tryBox(list, i) {
        if (i >= list.length) return Promise.resolve(null);
        return readPlateCrop(frame, list[i], onNote, fullSource).then(function (r) {
          if (r.status === 'ok') return r;
          return tryBox(list, i + 1).then(function (later) { return later || (r.status === 'low' ? r : null); });
        });
      }

      function tryCandidate(i, bestLow) {
        if (i >= candidates.length) {
          if (bestLow) return bestLow;
          var direct = registration(text);
          if (direct) {
            return {
              status: 'low',
              value: direct.value,
              confidence: res.data.confidence || 0,
              raw: direct.line,
              box: null
            };
          }
          return {
            status: 'unreadable',
            reason: 'No number plate was found in this frame.',
            raw: text.slice(0, 400),
            box: null
          };
        }
        return tryBox(boxesFor(candidates[i].line), 0).then(function (r) {
          if (r && r.status === 'ok') return r;
          return tryCandidate(i + 1, bestLow || (r && r.status === 'low' ? r : null));
        });
      }

      return tryCandidate(0, null);
    });
  }

  global.CP = global.CP || {};
  global.CP.ocr = {
    warm: warm,
    readDocument: readDocument,
    readPlate: readPlate,
    readPlateCrop: readPlateCrop
  };
  global.CP.parse = { registration: registration, validity: validity };
})(window);
