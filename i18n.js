/* PS-04 Check Post Entry Terminal
 * i18n.js
 *
 * Interface language. Three languages, all of the interface, not a part of
 * it: a half translated screen is worse than an English one.
 *
 * The spoken language of a dictation is a separate setting and stays separate.
 * An officer can run the screen in Kannada and dictate in Hindi.
 *
 * Usage:
 *   CP.i18n.add('kn', {...})        register a language
 *   CP.i18n.set('kn')               switch, re-renders everything marked
 *   CP.i18n.t('save.button')        one string
 *   CP.i18n.t('msg.plateRead', {v: 'KA 19 M 5308'})   with values
 *
 * In markup: data-i18n="key" on the element, data-i18n-attr="placeholder title"
 * when the text belongs in an attribute instead of the element body.
 */
(function (global) {
  'use strict';

  var dict = {
    en: {
      /* frame */
      'app.seal': 'KSP|SHIVAMOGGA|DISTRICT',
      'app.title': 'Check Post Entry Terminal',
      'app.subtitle': 'PS-04 Election Check Post Management System',
      'app.subtitleSuffix': 'Input module demonstration build',
      'meta.post': 'Check post',
      'meta.postValue': 'CP-07 Holehonnur Border',
      'meta.segment': 'Assembly segment',
      'meta.segmentValue': 'Bhadravati',
      'meta.shift': 'Shift',
      'meta.shiftValue': '30 Dec 2026, 06:00 to 14:00',
      'strip.demo': 'Demo build',
      'strip.demoText': 'Four inputs: dictation, document reading, vehicle plate reading, alert forwarding',
      'strip.privacy': 'Nothing here leaves the browser except the speech audio the browser itself sends',
      'uiLang.label': 'Interface',

      /* 01 vehicle */
      'sec1.num': '01',
      'sec1.title': 'Vehicle and plate',
      'sec1.note': 'Photograph the vehicle, then check the number it read',
      'field.reg': 'Registration number',
      'field.regHelp': 'Typed or read from a photo. Dictation is not offered for this field.',
      'capture.chooseVehicle': 'Choose photo or video',
      'capture.sampleVehicle': 'Load sample vehicle photo',
      'capture.vehicleHint': 'A video is read from a single frame.',
      'capture.cropHint': 'Drag a box over the plate to read it again',
      'capture.readArea': 'Read selected area',
      'capture.remove': 'Remove',
      'capture.sampleVehicleNote': 'Sample vehicle photograph',
      'field.colour': 'Vehicle colour',
      'field.colourHelp': 'Estimated from the photograph, not typed. Make, model and body class are not guessed from a picture.',

      /* 02 document */
      'sec2.num': '02',
      'sec2.title': 'Printed document',
      'sec2.note': 'Photograph the RC or other printed paper, then check what it read',
      'field.docNumber': 'Document number',
            'field.docNumberPlaceholder': 'Chassis or document reference',
'field.docNumberHelp': 'Typed. Document numbers are not dictated and are not read from a photo.',
      'capture.chooseDoc': 'Choose document photo',
      'capture.sampleDoc': 'Load sample RC',
      'capture.docHint': 'A print, or a straight photograph of the page on a flat surface.',
      'capture.sampleDocNote': 'Sample registration certificate',
      'raw.summary': 'Text as read from the document',
      'field.validity': 'Registration valid upto',
      'field.validityHelp': 'Read from the document photo only. Left empty when the document cannot be read.',

      /* 03 observation */
      'sec3.num': '03',
      'sec3.title': 'Officer observation',
      'sec3.note': 'What the officer saw, in the officer\'s own words',
      'field.language': 'Language spoken',
      'field.languageHelp': 'Chosen before dictation starts and locked while the microphone is open.',
      'lang.kn': 'Kannada',
      'lang.hi': 'Hindi',
      'lang.en': 'English',
      'btn.startDictation': 'Start dictation',
      'btn.stopDictation': 'Stop dictation',
      'rec.ready': 'Ready',
      'rec.opening': 'Opening the microphone',
      'rec.listening': 'Listening in',
      'rec.stopped': 'Stopped. Read it back below.',
      'rec.nothing': 'Nothing was recorded.',
      'rec.live': 'Listening...',
      'readback.title': 'Read back before it is used',
      'readback.placeholder': 'The transcript appears here after dictation. The officer can also type in this box.',
      'btn.confirm': 'Confirm',
      'btn.confirmed': 'Confirmed',
      'btn.confirmTranscript': 'Confirm transcript',
      'btn.confirmTyped': 'Confirm typed observation',
      'btn.dictateAgain': 'Dictate again',
      'state.notConfirmed': 'Not confirmed',
      'state.notConfirmedLong': 'Not confirmed. Read it, correct it, then confirm.',
      'state.nothingToConfirm': 'There is nothing to confirm yet.',
      'notes.typed': 'Typed, not dictated:',
      'notes.typedBody': 'registration numbers, cash amounts and document numbers. One misheard digit is the kind of error a check post cannot afford.',
      'notes.audio': 'Audio leaves this device.',
      'notes.audioBody': 'The browser sends the recording to its own speech service for recognition. A quiet place and a close microphone give the best result, so dictation stays optional and the field can always be typed.',
      'notes.noTranslation': 'No translation.',
      'notes.noTranslationBody': 'The transcript is stored in the language spoken and the language is recorded on the entry. A translation, if one is ever added, belongs beside the original and never in place of it.',
      'notice.noSpeech': 'This browser has no speech recognition.',
      'notice.noSpeechBody': 'Dictation is unavailable here, and the button is hidden rather than left there doing nothing. Chrome or Edge on a laptop or an Android phone will do it. Type the observation in the box below and confirm it the same way.',

      /* 04 alert */
      'sec4.num': '04',
      'sec4.title': 'Alert to the next check post',
      'sec4.note': 'What the next post receives, exactly as it was captured here',
      'alert.to': 'Send to',
      'alert.direction': 'Direction of travel',
      'alert.dirA': 'Towards Bhadravati',
      'alert.dirB': 'Towards Shivamogga',
      'alert.reason': 'Reason for the alert',
      'alert.reasonPlaceholder': 'For example: document expired, load not covered, vehicle turned back',
      'alert.preview': 'The receiving post sees',
      'alert.send': 'Send alert',
      'alert.saveFirst': 'Save the entry first. An alert carries confirmed data only.',
      'alert.ready': 'The alert will carry every confirmed value above, in the language it was spoken.',
      'alert.demoNote': 'This demonstration has no server. The alert is written into this browser and shown exactly as the next post would receive it. In the PS-04 build it posts to the alerts endpoint.',
      'alert.sent': 'Alert queued to',
      'alert.sentAt': 'at',
      'alert.again': 'Send another alert',
      'alert.none': 'Nothing to forward yet.',
      'receiver.tag': 'NEXT POST SEES',
      'receiver.note': 'Every value below was confirmed by the officer at this post.',
      'alert.field.plate': 'Registration',
      'alert.field.colour': 'Colour',
      'alert.field.validity': 'Valid upto',
      'alert.field.obs': 'Observation',
      'alert.field.language': 'Language',
      'alert.field.evidence': 'Read from',
      'alert.field.from': 'From post',
      'alert.field.reason': 'Reason',
      'alert.field.time': 'Raised at',
      'alert.notRecorded': 'not recorded',
      'alert.expired': 'Document expired',
      'alert.valid': 'Document in date',
      'alert.payload': 'Payload',
      'alert.queued': 'Queued alerts this session',

      /* record */
      'aside.num': '05',
      'aside.title': 'Check post entry',
      'sum.registration': 'Registration',
      'sum.registrationSource': 'Registration source',
      'sum.colour': 'Colour',
      'sum.docNumber': 'Document number',
      'sum.validity': 'Valid upto',
      'sum.observation': 'Observation',
      'sum.language': 'Language',
      'sum.notEntered': 'not entered',
      'sum.notRecorded': 'not recorded',
      'checks.title': 'Before save',
      'save.button': 'Save check post entry',
      'save.newEntry': 'Start a new entry',
      'save.outstandingOne': 'check is outstanding.',
      'save.outstandingMany': 'checks are outstanding.',
      'save.allPass': 'All checks pass. The entry can be saved.',
      'save.saved': 'Entry saved. Nothing else is written until you start a new one.',
      'saved.title': 'Saved entry',
      'log.title': 'Entries this session',
      'footer.line': 'Demonstration build for PS-04. Fields marked as read from a document or a photograph are filled by the browser, held for the officer\'s confirmation, and never saved unconfirmed.',
      'footer.attrib': 'Sample vehicle photograph: Abdulla Al Muhairi, CC BY 2.0, via Wikimedia Commons. Sample RC is a synthetic document.',

      /* sources and chips */
      'src.empty': 'NOT ENTERED',
      'src.typed': 'TYPED',
      'src.document': 'READ FROM DOCUMENT',
      'src.vehicle': 'READ FROM VEHICLE PHOTO',
      'src.edited': 'EDITED, CONFIRM AGAIN',
      'src.confirmedDocument': 'CONFIRMED / DOCUMENT',
      'src.confirmedPhoto': 'CONFIRMED / PHOTO',
      'src.sourceTyped': 'typed by the officer',
      'src.sourceDocument': 'read from the document photo',
      'src.sourceVehicle': 'read from the vehicle photo',
      'src.editedSuffix': 'edited by the officer, not yet confirmed',
      'src.notConfirmedSuffix': 'not yet confirmed',
      'src.confirmedSuffix': 'confirmed',
      'lang.notRecordedTyped': 'not recorded, typed',
      'lang.selected': 'selected',

      /* checks */
      'check.regEntered': 'Registration number entered',
      'check.confirmedAgainstDocument': 'confirmed against the document',
      'check.confirmedAgainstPhoto': 'confirmed against the photo',
      'check.confirmedAfterEdit': 'confirmed after editing',
      'check.agree': 'Plate and document agree',
      'check.obsRecorded': 'Observation recorded',
      'check.obsConfirmed': 'Observation read back and confirmed',
      'check.fieldReg': 'Registration number',
      'check.fieldColour': 'Vehicle colour',
      'check.fieldValidity': 'Validity date',

      /* progress */
      'progress.preparing': 'Preparing',

      /* messages */
      'msg.plateRead': 'Number plate read:',
      'msg.plateConfidence': 'confidence',
      'msg.plateMarked': 'The field is marked as read from the photo. Confirm it before the entry can be saved.',
      'msg.plateMatches': 'It matches the registration number already entered.',
      'msg.plateMismatch': 'The plate does not match the field.',
      'msg.plateMismatchBody': 'Plate reads {plate}, the field says {field}.',
      'msg.usePlate': 'Use the plate',
      'msg.keepField': 'Keep what is in the field',
      'msg.plateReplaced': 'Field replaced with the plate read:',
      'msg.keepFieldDone': 'The field was left as it was. The plate read is kept on the entry for the record.',
      'msg.plateLow': 'A reading came back, but the reader is not sure of it.',
      'msg.plateLowBody': 'It read {value} with confidence {conf}, which is too low to fill the field by itself.',
      'msg.useLowPlate': 'Use this reading anyway',
      'msg.plateLowHint': 'or drag a tighter box over the plate and press Read selected area.',
      'msg.plateNone': 'No number plate was read from this frame.',
      'msg.plateNoneBody': 'Drag a box over the plate and press Read selected area. The field was left empty rather than filled with a guess.',
      'msg.plateNoneReason': 'The plate may be small, at an angle, or in shadow.',
      'msg.cropStillNothing': 'Still nothing readable in that box.',
      'msg.cropHint': 'Try a tighter box around the characters only, or type the registration number.',
      'msg.colourEstimated': 'Colour estimated from the photo:',
      'msg.colourEstimatedBody': '{share}% of the sampled area. An estimate, not a reading. Confirm or correct it.',
      'msg.colourNotFilled': 'Colour not filled.',
      'msg.colourNotFilledBody': 'The photograph was too mixed for a colour estimate to be worth anything ({name} leads at only {share}%), so the field was left alone. Type it if it matters.',
      'msg.readerFailed': 'The reader could not run.',
      'msg.fileFailed': 'That file could not be opened.',
      'msg.sampleFailed': 'The sample photograph did not load.',
      'msg.docRead': 'Read from the document:',
      'msg.docConfidence': 'Confidence {conf}. Each field is marked as read from the document and stays unconfirmed until the officer confirms it.',
      'msg.docValidityLine': 'Validity taken from the line:',
      'msg.docDisagree': 'The document reads {doc}, which does not match the field ({field}). Resolve it before saving.',
      'msg.docAgrees': 'The document agrees with the registration number already entered.',
      'msg.docNone': 'Nothing usable was read from this document.',
      'msg.docNoneBody': 'No registration number and no validity date were found, so both fields were left as they were rather than filled with a guess. Try a straighter, closer photograph with the whole page in frame, or type the values.',
      'msg.docFailed': 'That document photo could not be opened.',
      'msg.notAllowed': 'Microphone access was blocked. Allow the microphone for this site in the browser, or type the observation instead.',
      'msg.serviceNotAllowed': 'The browser refused its speech service. Type the observation instead.',
      'msg.noMic': 'No microphone was found. Type the observation instead.',
      'msg.noSpeechHeard': 'Nothing was heard. Move closer to the microphone and try again.',
      'msg.network': 'The browser could not reach its speech service. Check the connection, or type the observation instead.',
      'msg.aborted': 'Dictation stopped.',
      'msg.langUnsupported': 'This browser does not recognise the selected language. Try another language, or type the observation instead.',
      'msg.startFailed': 'The microphone could not be opened.',
      'msg.confirmedAt': 'Confirmed by the officer at',
      'msg.alertSavedFirst': 'Save the entry first.'
    }
  };

  var lang = 'en';
  var listeners = [];

  function t(key, values) {
    var table = dict[lang] || dict.en;
    var out = table[key];
    if (out === undefined) out = dict.en[key];
    if (out === undefined) return key;
    if (values) {
      Object.keys(values).forEach(function (k) {
        out = out.split('{' + k + '}').join(String(values[k]));
      });
    }
    return out;
  }

  function add(code, table) {
    dict[code] = table;
  }

  function apply(root) {
    var scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      var text = t(key);
      if (el.hasAttribute('data-i18n-attr')) {
        el.setAttribute(el.getAttribute('data-i18n-attr'), text);
      } else {
        el.textContent = text;
      }
    });
    scope.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.documentElement.lang = lang === 'kn' ? 'kn' : (lang === 'hi' ? 'hi' : 'en');
  }

  function set(code) {
    if (!dict[code]) return;
    lang = code;
    apply(document);
    listeners.forEach(function (fn) { fn(code); });
  }

  function onChange(fn) { listeners.push(fn); }

  global.CP = global.CP || {};
  global.CP.i18n = {
    add: add,
    t: t,
    set: set,
    apply: apply,
    onChange: onChange,
    get lang() { return lang; },
    languages: ['en', 'kn', 'hi']
  };
})(window);
