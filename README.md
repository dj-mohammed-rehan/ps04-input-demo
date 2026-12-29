# PS-04 input module: dictation, document reading, plate reading

A standalone page that demonstrates four things for a check post entry, built for PS-04
(Election Check Post Management System, Shivamogga District Police).

Live: https://dj-mohammed-rehan.github.io/ps04-input-demo/

It is a demonstration, not a patch to the deployed PS-04 build. Nothing here needs an API key
or a signup. Everything runs in the browser.

## What it does

1. **Vehicle photo or video frame** reads the number plate and fills the registration number,
   and estimates the body colour when the photograph is clear enough to say anything.
2. **Document photo** reads a printed registration certificate and fills the registration
   number and the validity date. A plate read and a document read that disagree are flagged,
   not silently reconciled.
3. **Dictation** fills the officer's observation in Kannada, Hindi or English, then asks the
   officer to read it back. The transcript is stored in the language spoken, with the language
   code, and is never translated into English in place of the original.
4. **Alert to the next check post** carries what was captured here: the plate and where it came
   from, the colour, the validity date with an expired flag, and the observation in its own
   language. The page shows exactly what the receiving post would see, and the send button
   stays locked until the entry is saved, so only confirmed data can leave.

Every field that came from a photograph is marked with where it came from and stays
unconfirmed until the officer confirms it. The save button is disabled until every such field
is confirmed and the observation has been read back. Enter does not save and does not confirm.

The whole interface switches between English, Kannada and Hindi from the header. That is
separate from the spoken language of a dictation.

## Files

    index.html        the page
    console.css       all styling
    app.js            form state, provenance, the save gate, the alert payload
    voice-input.js    dictation (SpeechRecognition wrapper)
    ocr-engine.js     Tesseract wrapper, plate region search, registration and date parsers
    vehicle-plate.js  image and video frames, crop selection, colour estimate
    i18n.js           string table and the switch mechanism, English
    i18n.kn.js        Kannada strings
    i18n.hi.js        Hindi strings
    sample-images.js  the sample RC as an embedded image, and the sample vehicle photo URL

## Lifting it into the PS-04 app

Plain browser JavaScript, no build step. Load order: `i18n.js`, `i18n.kn.js`, `i18n.hi.js`,
`ocr-engine.js`, `voice-input.js`, `vehicle-plate.js`, `app.js`.

- **Dictation**: `CP.voice.create(handlers)` with `start()`, `stop()`, `setLang(code)`. Codes
  are `kn-IN`, `hi-IN`, `en-IN`. The `end` handler gives `{ text, lang, langLabel }`.
- **Reading**: `CP.ocr.readDocument(canvas)` and `CP.ocr.readPlate(frameCanvas, note, fullSizeImage)`.
  The plate read is better when it is given the full-size image and a smaller on-screen frame.
- **Parsers on their own**: `CP.parse.registration(text)` and `CP.parse.validity(text)` take raw
  OCR text and return the value plus the line it came from.
- **Strings**: `CP.i18n.t('key')` and `CP.i18n.add(code, table)`. The three tables are the
  complete list of what the interface says.
- **React**: the entry state is one object (`state.fields`) where each field carries
  `{ value, source, confidence, confirmed, edited }`. The save gate is a pure function over it
  (`buildChecks`), so it moves to a selector unchanged.

## The reader

Tesseract.js 5.1.1, loaded from jsDelivr, with the English model from tessdata.projectnaptha.com.
The first read downloads about 11 MB and the browser caches it. Open the page once before a demo
so that first click is not the one in front of judges.

The wasm core and the model are the only network dependency at run time, plus the sample vehicle
photograph, which comes from Wikimedia Commons.

## Honest limits

- **Dictation quality depends on the browser.** Chrome and Edge have speech recognition; Firefox
  and Safari do not, and the page says so instead of leaving a dead button. Chrome sends the audio
  to its own speech service, so the audio leaves the device. Kannada and Hindi recognition is
  weaker than English, which is why the read back step exists.
- **The plate reader is OCR, not a vision model.** It finds the plate-shaped line in the frame,
  crops it, and reads it with Tesseract. It reads a plate and estimates a colour. It does not
  recognise make, model or body type, and it does not guess: a reading under 40% confidence is
  offered but never filled automatically.
- **The document reader expects a clean print.** A straight, well lit photograph works; a crumpled
  or angled one often does not, and then the fields are left empty rather than filled with a wrong
  value.
- **The alert has no server behind it.** It is written into the browser and shown exactly as the
  next post would receive it. The page says so in words. In PS-04 it would post to the alerts API.
- **The Kannada and Hindi strings were written by the build agent, not a native speaker.** They
  need a native check before this is put in front of officers.

## Sample document

The sample RC in `sample-images.js` is a synthetic registration certificate made for this demo. It
is not a real document and says so on its face.

The sample vehicle photograph is "indian jeep" by Abdulla Al Muhairi, licensed CC BY 2.0, via
Wikimedia Commons: https://commons.wikimedia.org/wiki/File:IndianJeep5046367526.jpg
