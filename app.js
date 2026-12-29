/* PS-04 Check Post Entry Terminal
 * app.js
 *
 * Wires the three input methods into one check post entry:
 *   01 vehicle photo  -> registration number, colour estimate
 *   02 document photo -> registration number cross check, validity date
 *   03 dictation      -> officer observation, kept in the language spoken
 *
 * Nothing is saved until every field that came from a photo has been
 * confirmed by the officer, and the observation has been read back.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var T = function (key, values) { return window.CP.i18n.t(key, values); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var POST = { id: 'CP-07', name: 'CP-07 Holehonnur Border', segment: 'Bhadravati' };

  var state = {
    fields: {
      reg: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null },
      colour: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null },
      docNumber: { value: '', source: 'typed', confirmed: true, edited: false, confidence: null },
      validity: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null, iso: null }
    },
    plate: { value: null, confidence: null, box: null },
    document: { registration: null, validity: null, confidence: null, text: '' },
    obs: { lang: 'kn-IN', spokenLang: null, text: '', confirmed: false, source: 'none' },
    saved: false,
    entries: 0
  };

  var photoFields = ['reg', 'colour', 'validity'];

  /* ------------------------------------------------------------------ *
   * Field rendering
   * ------------------------------------------------------------------ */

  function chipText(kind) {
    return { empty: T('src.empty'), typed: T('src.typed'), document: T('src.document'), vehicle: T('src.vehicle') }[kind];
  }

  function chipFor(key) {
    var f = state.fields[key];
    if (f.source === 'typed') return { text: chipText('typed'), src: 'typed' };
    if (f.source === 'empty') return { text: chipText('empty'), src: 'empty' };
    if (f.edited) return { text: T('src.edited'), src: 'edited' };
    if (f.confirmed) {
      return {
        text: f.source === 'document' ? T('src.confirmedDocument') : T('src.confirmedPhoto'),
        src: 'confirmed'
      };
    }
    return { text: chipText(f.source), src: f.source };
  }

  function renderField(key) {
    var f = state.fields[key];
    var chip = $('chip-' + key);
    if (chip) {
      var c = chipFor(key);
      chip.textContent = c.text;
      chip.setAttribute('data-src', c.src);
    }
    var btn = document.querySelector('[data-confirm="' + key + '"]');
    if (btn) {
      var needsConfirm = (f.source === 'document' || f.source === 'vehicle') && !f.confirmed;
      btn.hidden = !needsConfirm && !f.confirmed;
      if (f.confirmed) {
        btn.hidden = false;
        btn.textContent = T('btn.confirmed') || 'Confirmed';
        btn.classList.add('done');
        btn.disabled = true;
      } else {
        btn.textContent = T('btn.confirm') || 'Confirm';
        btn.classList.remove('done');
        btn.disabled = false;
      }
      if (f.source === 'typed' || f.source === 'empty') btn.hidden = true;
    }
    renderSummary();
    renderChecks();
    renderAlert();
  }

  function setField(key, value, source, confidence) {
    var f = state.fields[key];
    f.value = value || '';
    f.source = value ? source : 'empty';
    f.confidence = typeof confidence === 'number' ? confidence : null;
    f.edited = false;
    f.confirmed = (source === 'typed');
    var input = inputFor(key);
    if (input && input.value !== f.value) input.value = f.value;
    renderField(key);
  }

  function inputFor(key) {
    return { reg: $('regNumber'), colour: $('colour'), docNumber: $('docNumber'), validity: $('validity') }[key];
  }

  /* ------------------------------------------------------------------ *
   * Summary, checks and the save gate
   * ------------------------------------------------------------------ */

  function sourceLabel(f) {
    if (f.source === 'empty') return T('sum.notEntered');
    if (f.source === 'typed') return T('src.sourceTyped');
    var base = f.source === 'document' ? T('src.sourceDocument') : T('src.sourceVehicle');
    if (f.edited) return base + ', ' + T('src.editedSuffix');
    return base + (f.confirmed ? ', ' + T('src.confirmedSuffix') : ', ' + T('src.notConfirmedSuffix'));
  }

  function renderSummary() {
    var f = state.fields;
    $('sum-reg').textContent = f.reg.value || T('sum.notEntered');
    $('sum-regsrc').textContent = sourceLabel(f.reg);
    $('sum-colour').textContent = f.colour.value || T('sum.notEntered');
    $('sum-docnum').textContent = f.docNumber.value || T('sum.notEntered');
    $('sum-validity').textContent = f.validity.value || T('sum.notEntered');
    $('sum-obs').textContent = state.obs.text
      ? state.obs.text.slice(0, 90) + (state.obs.text.length > 90 ? '...' : '')
      : T('sum.notRecorded');
    $('sum-lang').textContent = state.obs.source === 'voice'
      ? langLabel(state.obs.spokenLang || state.obs.lang)
      : (state.obs.text ? T('lang.notRecordedTyped') : langLabel(state.obs.lang) + ' ' + T('lang.selected'));
  }

  function langLabel(code) {
    var l = window.CP.voice.LANGS[code];
    return l ? l.label + ' (' + code + ')' : code;
  }

  function plateDocConflict() {
    var fromPlate = state.plate.value;
    var fromDoc = state.document.registration && state.document.registration.value;
    if (!fromPlate || !fromDoc) return null;
    var a = fromPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    var b = fromDoc.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return a === b ? null : { plate: fromPlate, doc: fromDoc };
  }

  function buildChecks() {
    var f = state.fields;
    var list = [];

    list.push({ ok: !!f.reg.value, text: T('check.regEntered') });

    ['reg', 'colour', 'validity'].forEach(function (key) {
      var field = f[key];
      if (field.source !== 'document' && field.source !== 'vehicle') return;
      var label = { reg: T('check.fieldReg'), colour: T('check.fieldColour'), validity: T('check.fieldValidity') }[key];
      list.push({
        ok: field.confirmed,
        text: label + ' ' + (field.edited ? T('check.confirmedAfterEdit') : (field.source === 'document' ? T('check.confirmedAgainstDocument') : T('check.confirmedAgainstPhoto')))
      });
    });

    var conflict = plateDocConflict();
    if (conflict) {
      list.push({ ok: false, text: T('check.agree') + ' (' + conflict.plate + ' / ' + conflict.doc + ')' });
    }

    list.push({ ok: !!state.obs.text, text: T('check.obsRecorded') });
    list.push({ ok: !!state.obs.text && state.obs.confirmed, text: T('check.obsConfirmed') });

    return list;
  }

  function renderChecks() {
    var checks = buildChecks();
    var html = checks.map(function (c) {
      return '<li class="' + (c.ok ? 'ok' : 'no') + '"><span class="mark">' + (c.ok ? 'OK' : 'NO') + '</span><span>' + esc(c.text) + '</span></li>';
    }).join('');
    $('checks').innerHTML = html;

    var failing = checks.filter(function (c) { return !c.ok; }).length;
    var btn = $('saveBtn');
    var note = $('saveNote');

    if (state.saved) {
      btn.disabled = false;
      btn.textContent = T('save.newEntry');
      note.textContent = T('save.saved');
      note.classList.add('ok');
      renderAlert();
      return;
    }

    btn.disabled = failing > 0;
    btn.textContent = T('save.button');
    if (failing === 0) {
      note.textContent = T('save.allPass');
      note.classList.add('ok');
    } else {
      note.textContent = failing + ' ' + (failing === 1 ? T('save.outstandingOne') : T('save.outstandingMany'));
      note.classList.remove('ok');
    }
  }

  /* ------------------------------------------------------------------ *
   * Save
   * ------------------------------------------------------------------ */

  function buildRecord() {
    var f = state.fields;
    var voice = state.obs.source === 'voice';
    var now = new Date();
    var serial = String(state.entries + 1).padStart(3, '0');
    return {
      record_id: POST.id + '-' + now.toISOString().slice(0, 10).replace(/-/g, '') + '-' + serial,
      post: POST.name,
      assembly_segment: POST.segment,
      recorded_at: now.toISOString(),
      registration: {
        value: f.reg.value,
        source: f.reg.source === 'vehicle' ? 'vehicle_photo' : (f.reg.source === 'document' ? 'document_photo' : 'typed'),
        read_confidence: f.reg.confidence,
        confirmed: f.reg.source === 'typed' ? true : f.reg.confirmed
      },
      vehicle_colour: {
        value: f.colour.value || null,
        source: f.colour.value ? 'vehicle_photo_estimate' : null,
        confirmed: f.colour.source === 'typed' ? true : f.colour.confirmed
      },
      document: {
        number: { value: f.docNumber.value || null, source: 'typed' },
        valid_upto: f.validity.value
          ? { value: f.validity.value, iso: f.validity.iso || null, source: 'document_photo', read_confidence: f.validity.confidence, confirmed: f.validity.confirmed }
          : null
      },
      observation: {
        language: voice ? langLabel(state.obs.spokenLang || state.obs.lang) : null,
        language_code: voice ? (state.obs.spokenLang || state.obs.lang) : null,
        language_recorded: voice,
        text: state.obs.text,
        source: state.obs.source,
        confirmed: state.obs.confirmed,
        translated: false
      },
      reads: {
        plate_from_photo: state.plate.value,
        registration_from_document: state.document.registration ? state.document.registration.value : null,
        document_ocr_confidence: state.document.confidence
      }
    };
  }

  function save() {
    var record = buildRecord();
    state.saved = true;
    state.entries += 1;
    state.recordId = record.record_id;
    state.alerted = false;
    $('savedJson').textContent = JSON.stringify(record, null, 2);
    $('savedBox').hidden = false;

    var li = document.createElement('li');
    li.innerHTML = '<b>' + esc(record.record_id) + '</b> ' + esc(record.registration.value)
      + ' / ' + esc(record.observation.language_code || 'typed')
      + ' / ' + esc(new Date().toLocaleTimeString('en-IN', { hour12: false }));
    $('logList').prepend(li);
    $('logWrap').hidden = false;

    try {
      var key = 'ps04.entries';
      var all = JSON.parse(localStorage.getItem(key) || '[]');
      all.unshift(record);
      localStorage.setItem(key, JSON.stringify(all.slice(0, 20)));
    } catch (e) {
      /* storage is optional; the entry is on screen either way */
    }

    renderChecks();
    renderAlert();
  }

  function resetEntry() {
    state.fields = {
      reg: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null },
      colour: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null },
      docNumber: { value: '', source: 'typed', confirmed: true, edited: false, confidence: null },
      validity: { value: '', source: 'empty', confirmed: false, edited: false, confidence: null, iso: null }
    };
    state.plate = { value: null, confidence: null, box: null };
    state.document = { registration: null, validity: null, confidence: null, text: '' };
    state.obs = { lang: state.obs.lang, spokenLang: null, text: '', confirmed: false, source: 'none' };
    state.saved = false;
    state.alerted = false;
    state.recordId = null;
    $('alertPayloadWrap').hidden = true;

    ['reg', 'colour', 'docNumber', 'validity'].forEach(function (k) {
      var input = inputFor(k);
      if (input) input.value = '';
    });
    $('savedBox').hidden = true;
    $('docFrame').hidden = true;
    $('docOutcome').hidden = true;
    $('docRawWrap').hidden = true;
    $('vehFrame').hidden = true;
    $('vehOutcome').hidden = true;
    // the read back panel stays open: typing an observation is always allowed
    $('recLive').hidden = true;
    $('obsText').value = '';
    $('obsState').textContent = T('state.notConfirmed');
    $('obsState').classList.remove('ok');
    renderField('reg');
    renderField('colour');
    renderField('docNumber');
    renderField('validity');
  }

  /* ------------------------------------------------------------------ *
   * Vehicle photo
   * ------------------------------------------------------------------ */

  var vehCanvas = $('vehCanvas');
  var vehCrop = null;

  function vehNote(note) {
    if (note && typeof note.progress === 'number' && note.status) {
      $('vehBar').style.width = Math.round(note.progress * 100) + '%';
      $('vehProgressText').textContent = note.status + ' ' + Math.round(note.progress * 100) + '%';
    } else if (note && note.error) {
      $('vehProgressText').textContent = note.error;
    }
  }

  function vehOutcome(html, kind) {
    var el = $('vehOutcome');
    el.className = 'outcome' + (kind ? ' ' + kind : '');
    el.innerHTML = html;
    el.hidden = false;
  }

  function setVehProgress(on) {
    $('vehProgress').hidden = !on;
    if (!on) {
      $('vehBar').style.width = '0%';
      $('vehProgressText').textContent = 'Preparing';
    }
  }

  function applyPlate(result) {
    state.plate.value = result.value;
    state.plate.confidence = result.confidence;
    if (result.box) state.plate.box = result.box;
    state.plate.confidence = result.confidence;
    state.plate.box = result.box || null;
    if (result.box) window.CP.vehicle.drawFrame(vehCanvas, state.vehSource, result.box);

    var f = state.fields.reg;
    var same = f.value && f.value.replace(/[^A-Z0-9]/gi, '').toUpperCase() === result.value.replace(/[^A-Z0-9]/gi, '').toUpperCase();

    if (!f.value) {
      setField('reg', result.value, 'vehicle', result.confidence);
      vehOutcome('<p><b>Number plate read:</b> ' + esc(result.value) + ' (confidence ' + Math.round(result.confidence) + ').</p>'
        + '<p>The field is marked as read from the photo. Confirm it before the entry can be saved.</p>', 'ok');
    } else if (same) {
      setField('reg', result.value, f.source === 'document' ? 'document' : 'vehicle', f.confidence);
      vehOutcome('<p><b>Number plate read:</b> ' + esc(result.value) + '. It matches the registration number already entered.</p>', 'ok');
    } else {
      vehOutcome('<p><b>The plate does not match the field.</b></p>'
        + '<p>Plate reads ' + esc(result.value) + ', the field says ' + esc(f.value) + '.</p>'
        + '<p><button type="button" class="btn small" id="usePlate">Use the plate</button> '
        + '<button type="button" class="btn small" id="keepField">Keep what is in the field</button></p>', 'warn');
      $('usePlate').onclick = function () {
        setField('reg', result.value, 'vehicle', result.confidence);
        vehOutcome('<p><b>Field replaced with the plate read:</b> ' + esc(result.value) + '. Confirm it before saving.</p>', 'ok');
      };
      $('keepField').onclick = function () {
        vehOutcome('<p>The field was left as it was. The plate read is kept on the entry for the record.</p>', '');
      };
    }
    renderSummary();
  }

  function offerColour() {
    var colour = window.CP.vehicle.estimateColour(vehCanvas);
    if (!colour) return '';
    var f = state.fields.colour;
    if (colour.share >= 0.45 && !f.value) {
      setField('colour', colour.name, 'vehicle', Math.round(colour.share * 100));
      return '<p><b>Colour estimated from the photo:</b> ' + esc(colour.name)
        + ' (' + Math.round(colour.share * 100) + '% of the sampled area). An estimate, not a reading. Confirm or correct it.</p>';
    }
    return '<p><b>Colour not filled.</b> The photograph was too mixed for a colour estimate to be worth anything ('
      + esc(colour.name) + ' leads at only ' + Math.round(colour.share * 100) + '%), so the field was left alone. Type it if it matters.</p>';
  }

  function runVehicleRead() {
    setVehProgress(true);
    $('vehOutcome').hidden = true;
    window.CP.ocr.readPlate(vehCanvas, vehNote, state.vehSource).then(function (result) {
      setVehProgress(false);
      if (result.status === 'low') {
        vehCanvas.dataset.active = '1';
        $('vehCropHint').hidden = false;
        vehOutcome('<p><b>A reading came back, but the reader is not sure of it.</b></p>'
          + '<p>It read <b>' + esc(result.value) + '</b> with confidence ' + Math.round(result.confidence) + ', which is too low to fill the field by itself.</p>'
          + '<p><button type="button" class="btn small" id="useLowPlate">Use this reading anyway</button> '
          + 'or drag a tighter box over the plate and press Read selected area.</p>', 'warn');
        $('useLowPlate').onclick = function () {
          applyPlate({ value: result.value, confidence: result.confidence, box: result.box });
          $('vehOutcome').innerHTML += offerColour();
        };
      } else if (result.status === 'ok') {
        applyPlate(result);
        $('vehOutcome').innerHTML += offerColour();
      } else {
        vehCanvas.dataset.active = '1';
        $('vehCropHint').hidden = false;
        vehOutcome('<p><b>No number plate was read from this frame.</b></p>'
          + '<p>' + esc(result.reason || 'The plate may be small, at an angle, or in shadow.') + '</p>'
          + '<p>Drag a box over the plate and press Read selected area. The field was left empty rather than filled with a guess.</p>', 'bad');
      }
    }).catch(function (err) {
      setVehProgress(false);
      vehOutcome('<p><b>The reader could not run.</b> ' + esc(err && err.message ? err.message : err) + '</p>', 'bad');
    });
  }

  function showVehicle(source, note) {
    state.vehSource = source;
    state.plate = { value: null, confidence: null, box: null };
    vehCrop = null;
    $('vehFrame').hidden = false;
    $('vehCropRead').disabled = true;
    vehCanvas.dataset.active = '0';
    $('vehCropHint').hidden = true;
    window.CP.vehicle.drawFrame(vehCanvas, source, null);
    $('vehFrameNote').textContent = note || '';
    runVehicleRead();
  }

  $('vehFile').addEventListener('change', function (event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var isVideo = /^video\//.test(file.type);
    var load = isVideo ? window.CP.vehicle.loadVideoFrame(file, 0.8) : window.CP.vehicle.loadImageFile(file);
    load.then(function (res) {
      showVehicle(res.image, res.note || (isVideo ? 'Video frame' : file.name));
    }).catch(function (err) {
      vehOutcome('<p><b>That file could not be opened.</b> ' + esc(err.message) + '</p>', 'bad');
    });
    event.target.value = '';
  });

  $('vehSample').addEventListener('click', function () {
    var img = new Image();
    img.onload = function () { showVehicle(img, 'Sample vehicle photograph'); };
    img.onerror = function () { vehOutcome('<p><b>The sample photograph did not load.</b></p>', 'bad'); };
    img.crossOrigin = 'anonymous';
    img.src = window.PS04_SAMPLES.vehicle;
  });

  $('vehClear').addEventListener('click', function () {
    $('vehFrame').hidden = true;
    $('vehOutcome').hidden = true;
    $('vehFrameNote').textContent = '';
    state.vehSource = null;
  });

  window.CP.vehicle.attachCropSelect(vehCanvas, function (box) {
    vehCrop = box;
    window.CP.vehicle.drawFrame(vehCanvas, state.vehSource, box);
    var valid = (box.x1 - box.x0) > 20 && (box.y1 - box.y0) > 8;
    $('vehCropRead').disabled = !valid;
  });

  $('vehCropRead').addEventListener('click', function () {
    if (!vehCrop) return;
    setVehProgress(true);
    window.CP.ocr.readPlateCrop(vehCanvas, vehCrop, vehNote, state.vehSource).then(function (result) {
      setVehProgress(false);
      if (result.status === 'ok') {
        applyPlate(result);
        $('vehCropHint').hidden = true;
        vehCanvas.dataset.active = '0';
      } else {
        vehOutcome('<p><b>Still nothing readable in that box.</b> ' + esc(result.reason || '') + '</p>'
          + '<p>Try a tighter box around the characters only, or type the registration number.</p>', 'bad');
      }
    }).catch(function (err) {
      setVehProgress(false);
      vehOutcome('<p><b>The reader could not run.</b> ' + esc(err.message) + '</p>', 'bad');
    });
  });

  /* ------------------------------------------------------------------ *
   * Document photo
   * ------------------------------------------------------------------ */

  function docNote(note) {
    if (note && typeof note.progress === 'number' && note.status) {
      $('docBar').style.width = Math.round(note.progress * 100) + '%';
      $('docProgressText').textContent = note.status + ' ' + Math.round(note.progress * 100) + '%';
    } else if (note && note.error) {
      $('docProgressText').textContent = note.error;
    }
  }

  function setDocProgress(on) {
    $('docProgress').hidden = !on;
    if (!on) {
      $('docBar').style.width = '0%';
      $('docProgressText').textContent = 'Preparing';
    }
  }

  function docOutcome(html, kind) {
    var el = $('docOutcome');
    el.className = 'outcome' + (kind ? ' ' + kind : '');
    el.innerHTML = html;
    el.hidden = false;
  }

  function runDocumentRead(image) {
    var canvas = document.createElement('canvas');
    var scale = Math.min(1, 1800 / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
    canvas.width = Math.round((image.naturalWidth || image.width) * scale);
    canvas.height = Math.round((image.naturalHeight || image.height) * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

    setDocProgress(true);
    $('docOutcome').hidden = true;
    $('docRawWrap').hidden = true;

    window.CP.ocr.readDocument(canvas, docNote).then(function (result) {
      setDocProgress(false);
      state.document.text = result.text || '';
      state.document.confidence = result.confidence || null;
      state.document.registration = result.registration || null;
      state.document.validity = result.validity || null;

      $('docRaw').textContent = state.document.text || '(nothing)';
      $('docRawWrap').hidden = false;

      var filled = [];
      var notes = [];

      if (result.registration) {
        var f = state.fields.reg;
        if (!f.value) {
          setField('reg', result.registration.value, 'document', result.confidence);
          filled.push('registration number ' + result.registration.value);
        } else if (f.value.replace(/[^A-Z0-9]/gi, '').toUpperCase() !== result.registration.value.replace(/[^A-Z0-9]/gi, '').toUpperCase()) {
          notes.push('The document reads <b>' + esc(result.registration.value) + '</b>, which does not match the field (<b>' + esc(f.value) + '</b>). Resolve it before saving.');
        } else {
          notes.push('The document agrees with the registration number already entered.');
        }
      }

      if (result.validity) {
        setField('validity', result.validity.display, 'document', result.confidence);
        state.fields.validity.iso = result.validity.iso;
        filled.push('validity ' + result.validity.display);
      }

      if (result.status === 'ok') {
        var html = '<p><b>Read from the document:</b> ' + esc(filled.join(', ')) + '.</p>'
          + '<p>Confidence ' + Math.round(result.confidence) + '. Each field is marked as read from the document and stays unconfirmed until the officer confirms it.</p>';
        if (result.validity) {
          html += '<p class="small">Validity taken from the line: ' + esc(result.validity.line) + '</p>';
        }
        notes.forEach(function (n) { html += '<p>' + n + '</p>'; });
        docOutcome(html, notes.length ? 'warn' : 'ok');
      } else {
        docOutcome('<p><b>Nothing usable was read from this document.</b></p>'
          + '<p>No registration number and no validity date were found, so both fields were left as they were rather than filled with a guess. Try a straighter, closer photograph with the whole page in frame, or type the values.</p>', 'bad');
      }
      renderSummary();
      renderChecks();
    }).catch(function (err) {
      setDocProgress(false);
      docOutcome('<p><b>The reader could not run.</b> ' + esc(err && err.message ? err.message : err) + '</p>', 'bad');
    });
  }

  function showDocument(src, note) {
    var img = $('docPreview');
    img.onload = function () {
      $('docFrame').hidden = false;
      $('docFrameNote').textContent = note || '';
      runDocumentRead(img);
    };
    img.onerror = function () { docOutcome('<p><b>That document photo could not be opened.</b></p>', 'bad'); };
    img.src = src;
  }

  $('docFile').addEventListener('change', function (event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var url = URL.createObjectURL(file);
    showDocument(url, file.name);
    event.target.value = '';
  });

  $('docSample').addEventListener('click', function () {
    showDocument(window.PS04_SAMPLES.rc, 'Sample registration certificate');
  });

  $('docClear').addEventListener('click', function () {
    $('docFrame').hidden = true;
    $('docOutcome').hidden = true;
    $('docRawWrap').hidden = true;
  });

  /* ------------------------------------------------------------------ *
   * Dictation
   * ------------------------------------------------------------------ */

  var dictation = null;
  var timerSeconds = 0;

  function fmtTime(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function setLangButtons(disabled) {
    document.querySelectorAll('.segmented button').forEach(function (b) {
      b.disabled = !!disabled;
    });
  }

  function selectLang(code) {
    state.obs.lang = code;
    document.querySelectorAll('.segmented button').forEach(function (b) {
      b.setAttribute('aria-checked', b.dataset.lang === code ? 'true' : 'false');
    });
    $('chip-lang').textContent = langLabel(code).replace(/ \(.*\)/, '').toUpperCase();
    $('readbackLang').textContent = langLabel(code).replace(/ \(.*\)/, '').toUpperCase();
    renderSummary();
  }

  function setRecStatus(text) { $('recStatus').textContent = text; }

  function initVoice() {
    if (!window.CP.voice.isSupported()) {
      var notice = $('speechSupport');
      notice.className = 'notice warn';
      notice.innerHTML = '<b>This browser has no speech recognition.</b> Dictation is unavailable here, and the button is hidden rather than left there doing nothing. Chrome or Edge on a laptop or an Android phone will do it. Type the observation in the box below and confirm it the same way.';
      notice.hidden = false;
      $('recordRow').hidden = true;
      $('speechPrivacy').hidden = true;
      $('readback').hidden = false;
      $('readbackLang').textContent = langLabel(state.obs.lang).replace(/ \(.*\)/, '').toUpperCase();
      $('obsConfirm').textContent = 'Confirm typed observation';
      setLangButtons(true);
      return;
    }

    dictation = window.CP.voice.create({
      start: function () {
        $('recBtn').classList.add('on');
        $('recBtnText').textContent = T('btn.stopDictation');
        setRecStatus(T('rec.listening') + ' ' + langLabel(state.obs.lang).replace(/ \(.*\)/, ''));
        setLangButtons(true);
        $('recLive').hidden = false;
        $('recLive').textContent = T('rec.live');
      },
      partial: function (p) {
        $('recLive').innerHTML = esc(p.final) + (p.interim ? ' <span class="interim">' + esc(p.interim) + '</span>' : '');
      },
      tick: function (t) {
        timerSeconds = t.seconds;
        $('recTimer').textContent = fmtTime(t.seconds);
      },
      error: function (e) {
        setRecStatus(e.message);
        if (e.code === 'not-allowed' || e.code === 'audio-capture' || e.code === 'service-not-allowed') {
          $('recLive').hidden = true;
        }
      },
      end: function (result) {
        $('recBtn').classList.remove('on');
        $('recBtnText').textContent = T('btn.startDictation');
        setLangButtons(false);
        $('recLive').hidden = true;
        $('recTimer').textContent = fmtTime(timerSeconds);
        setRecStatus(result.text ? T('rec.stopped') : T('rec.nothing'));

        if (!result.text) return;
        state.obs.spokenLang = result.lang;
        state.obs.source = 'voice';
        state.obs.confirmed = false;
        state.obs.text = result.text;
        $('obsText').value = result.text;
        $('readbackLang').textContent = langLabel(result.lang).replace(/ \(.*\)/, '').toUpperCase();
        $('readback').hidden = false;
        $('obsState').textContent = T('state.notConfirmedLong');
        $('obsState').classList.remove('ok');
        renderSummary();
        renderChecks();
      }
    });

    $('recBtn').addEventListener('click', function () {
      if (!dictation) return;
      if (dictation.status === 'recording') {
        dictation.stop();
      } else {
        timerSeconds = 0;
        $('recTimer').textContent = '00:00';
        setRecStatus(T('rec.opening'));
        dictation.start();
      }
    });
  }

  document.querySelectorAll('.segmented button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.disabled) return;
      selectLang(b.dataset.lang);
    });
  });

  $('obsText').addEventListener('input', function () {
    state.obs.text = $('obsText').value;
    state.obs.confirmed = false;
    if (!state.obs.source || state.obs.source === 'none') state.obs.source = 'typed';
    $('obsState').textContent = T('state.notConfirmedLong');
    $('obsState').classList.remove('ok');
    renderSummary();
    renderChecks();
    renderAlert();
  });

  $('obsConfirm').addEventListener('click', function () {
    state.obs.text = $('obsText').value.trim();
    if (!state.obs.text) {
      $('obsState').textContent = T('state.nothingToConfirm');
      return;
    }
    state.obs.confirmed = true;
    state.obs.spokenLang = state.obs.spokenLang || state.obs.lang;
    $('obsState').textContent = T('msg.confirmedAt') + ' ' + new Date().toLocaleTimeString('en-IN', { hour12: false });
    $('obsState').classList.add('ok');
    renderSummary();
    renderChecks();
    renderAlert();
  });

  $('obsClear').addEventListener('click', function () {
    state.obs.text = '';
    state.obs.confirmed = false;
    state.obs.spokenLang = null;
    state.obs.source = 'none';
    $('obsText').value = '';
    // the read back panel stays open
    $('recLive').hidden = true;
    setRecStatus(T('rec.ready'));
    $('obsState').textContent = 'Not confirmed';
    $('obsState').classList.remove('ok');
    renderSummary();
    renderChecks();
    renderAlert();
  });

  /* ------------------------------------------------------------------ *
   * Field inputs and confirm buttons
   * ------------------------------------------------------------------ */

  function bindInput(key, transform) {
    var input = inputFor(key);
    input.addEventListener('input', function () {
      var value = transform ? transform(input.value) : input.value;
      var f = state.fields[key];
      var wasPhoto = f.source === 'document' || f.source === 'vehicle';
      f.value = value;
      if (wasPhoto) {
        f.edited = true;
        f.confirmed = false;
      } else {
        f.source = value ? 'typed' : 'empty';
        f.confirmed = true;
      }
      if (input.value !== value) input.value = value;
      renderField(key);
    });
  }

  bindInput('reg', function (v) { return v.toUpperCase(); });
  bindInput('colour', null);
  bindInput('docNumber', function (v) { return v.toUpperCase(); });
  bindInput('validity', null);

  document.querySelectorAll('[data-confirm]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.dataset.confirm;
      var f = state.fields[key];
      if (!f.value) return;
      f.confirmed = true;
      f.edited = false;
      renderField(key);
    });
  });

  $('saveBtn').addEventListener('click', function () {
    if (state.saved) {
      resetEntry();
      return;
    }
    var failing = buildChecks().filter(function (c) { return !c.ok; });
    if (failing.length) return;
    save();
  });

  // Enter never saves and never confirms. Confirmations are deliberate acts.
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter') return;
    var el = event.target;
    if (el && el.tagName === 'TEXTAREA') return;
    event.preventDefault();
  });

  /* ------------------------------------------------------------------ *
   * Alert to the next check post
   * ------------------------------------------------------------------ */

  var alertSeq = 0;

  function alertPayload() {
    var f = state.fields;
    var voice = state.obs.source === 'voice';
    var valid = state.fields.validity.iso || null;
    var expired = valid ? (valid < new Date().toISOString().slice(0, 10)) : null;
    alertSeq += 1;
    return {
      alert_id: 'ALERT-' + POST.id + '-' + Date.now() + '-' + alertSeq,
      record_id: state.recordId || null,
      from_post: POST.name,
      to_post: $('alertTo').value,
      direction: $('alertDirection').value,
      raised_at: new Date().toISOString(),
      reason: ($('alertReason').value || '').trim() || null,
      vehicle: {
        registration: f.reg.value || null,
        registration_source: f.reg.source === 'vehicle' ? 'vehicle_photo' : (f.reg.source === 'document' ? 'document_photo' : 'typed'),
        colour: f.colour.value || null
      },
      document: {
        valid_upto: f.validity.value || null,
        valid_upto_iso: valid,
        expired: expired
      },
      observation: {
        language: voice ? langLabel(state.obs.spokenLang || state.obs.lang) : null,
        language_code: voice ? (state.obs.spokenLang || state.obs.lang) : null,
        text: state.obs.text || null,
        translated: false
      },
      evidence: {
        plate_read_confidence: state.plate.confidence,
        document_read_confidence: state.document.confidence,
        plate_matched_document: plateDocConflict() ? false : (state.plate.value && state.document.registration ? true : null)
      },
      confirmed_by_officer: true
    };
  }

  function receiverRow(label, value, note) {
    return '<div class="receiver-row"><dt>' + esc(label) + '</dt><dd>' + value
      + (note ? ' <span class="receiver-sub">' + esc(note) + '</span>' : '') + '</dd></div>';
  }

  function renderAlert() {
    var f = state.fields;
    var voice = state.obs.source === 'voice';
    $('receiverTo').textContent = $('alertTo').value;
    $('receiverFrom').textContent = T('alert.field.from') + ' ' + POST.name;

    var valid = f.validity.iso;
    var status = '';
    if (valid) {
      status = valid < new Date().toISOString().slice(0, 10) ? T('alert.expired') : T('alert.valid');
    }

    var none = '<i>' + esc(T('alert.notRecorded')) + '</i>';
    var rows = '';
    rows += receiverRow(T('alert.field.plate'), f.reg.value ? '<b class="mono">' + esc(f.reg.value) + '</b>' : none,
      f.reg.value ? sourceLabel(f.reg) : '');
    rows += receiverRow(T('alert.field.colour'), f.colour.value ? esc(f.colour.value) : none, f.colour.value ? T('msg.colourEstimated').replace(':', '') : '');
    rows += receiverRow(T('alert.field.validity'), f.validity.value ? '<b class="mono">' + esc(f.validity.value) + '</b>' : none, status);
    rows += receiverRow(T('alert.field.obs'), state.obs.text ? esc(state.obs.text) : none,
      voice ? langLabel(state.obs.spokenLang || state.obs.lang) : (state.obs.text ? T('lang.notRecordedTyped') : ''));
    rows += receiverRow(T('alert.field.evidence'),
      [state.plate.value ? 'plate photo (' + T('msg.plateConfidence') + ' ' + Math.round(state.plate.confidence || 0) + ')' : null,
        state.document.registration || state.document.validity ? 'document photo (' + T('msg.plateConfidence') + ' ' + Math.round(state.document.confidence || 0) + ')' : null]
        .filter(Boolean).join(', ') || none, '');
    rows += receiverRow(T('alert.field.time'), esc(new Date().toLocaleString('en-IN', { hour12: false })), '');
    $('receiverGrid').innerHTML = rows;

    var btn = $('alertSend');
    var stateText = $('alertState');
    if (state.alerted) {
      btn.disabled = false;
      btn.textContent = T('alert.again');
      stateText.textContent = T('alert.sent') + ' ' + state.alertedTo + ' ' + T('alert.sentAt') + ' ' + state.alertedAt + '.';
      stateText.classList.add('ok');
    } else if (!state.saved) {
      btn.disabled = true;
      btn.textContent = T('alert.send');
      stateText.textContent = T('alert.saveFirst');
      stateText.classList.remove('ok');
    } else {
      btn.disabled = false;
      btn.textContent = T('alert.send');
      stateText.textContent = T('alert.ready');
      stateText.classList.remove('ok');
    }
  }

  ['alertTo', 'alertDirection'].forEach(function (id) {
    $(id).addEventListener('change', renderAlert);
  });

  $('alertSend').addEventListener('click', function () {
    if (!state.saved) return;
    var payload = alertPayload();
    state.alerted = true;
    state.alertedTo = payload.to_post;
    state.alertedAt = new Date().toLocaleTimeString('en-IN', { hour12: false });
    $('alertPayload').textContent = JSON.stringify(payload, null, 2);
    $('alertPayloadWrap').hidden = false;

    var li = document.createElement('li');
    li.innerHTML = '<b>' + esc(payload.to_post) + '</b> ' + esc(payload.vehicle.registration || '')
      + ' / ' + esc(state.alertedAt) + (payload.document.expired ? ' / document expired' : '');
    $('alertLog').prepend(li);
    $('alertLogWrap').hidden = false;

    try {
      var key = 'ps04.alerts';
      var all = JSON.parse(localStorage.getItem(key) || '[]');
      all.unshift(payload);
      localStorage.setItem(key, JSON.stringify(all.slice(0, 20)));
    } catch (e) { /* optional */ }

    renderAlert();
  });

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  function tickClock() {
    $('clock').textContent = new Date().toLocaleString('en-IN', {
      weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    });
  }

  function setInterfaceLanguage(code) {
    window.CP.i18n.set(code);
    document.querySelectorAll('[data-uilang]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.uilang === code ? 'true' : 'false');
    });
    ['reg', 'colour', 'docNumber', 'validity'].forEach(renderField);
    renderSummary();
    renderChecks();
    renderAlert();
    setRecStatus(T('rec.ready'));
    if (state.obs.confirmed) {
      $('obsState').textContent = T('msg.confirmedAt');
    } else {
      $('obsState').textContent = state.obs.text ? T('state.notConfirmedLong') : T('state.notConfirmed');
    }
  }

  document.querySelectorAll('[data-uilang]').forEach(function (b) {
    b.addEventListener('click', function () { setInterfaceLanguage(b.dataset.uilang); });
  });

  selectLang('kn-IN');
  initVoice();
  renderField('reg');
  renderField('colour');
  renderField('docNumber');
  renderField('validity');
  tickClock();
  setInterval(tickClock, 20000);

  // Start loading the reader now so the first photograph is quick.
  window.CP.ocr.warm(function () {});
})();
