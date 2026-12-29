# PS-04 input module: dictation, document reading, plate reading

A standalone page that demonstrates three input methods for a check post entry, built for
PS-04 (Election Check Post Management System, Shivamogga District Police).

It is a demonstration, not a patch to the deployed PS-04 build. Nothing here calls a server,
needs an API key or needs a signup. Everything runs in the browser.

## What it does

1. **Vehicle photo or video frame** reads the number plate and fills the registration number,
   and estimates the body colour when the photograph is clear enough to say anything.
2. **Document photo** reads a printed registration certificate and fills the registration
   number and the validity date.
3. **Dictation** fills the officer's observation in Kannada, Hindi or English, then asks the
   officer to read it back.

Every field that came from a photograph is marked with where it came from, and stays
unconfirmed until the officer confirms it. The save button is disabled until every such field
is confirmed and the observation has been read back.

## Files

    index.html                      the page
    assets/console.css              all styling
    assets/app.js                   form state, provenance, the save gate
    assets/voice-input.js           dictation (SpeechRecognition wrapper)
    assets/ocr-engine.js            Tesseract wrapper + registration and date parsers
    assets/vehicle-plate.js         image/video frame, crop selection, colour estimate
    assets/tesseract/               Tesseract.js worker, wasm core, English model (self hosted)
    assets/sample-rc.png            synthetic RC used by "Load sample RC"
    assets/sample-vehicle.jpg       sample vehicle photograph (CC BY 2.0, see below)

## Lifting it into the PS-04 app

The three modules are plain browser JavaScript with no build step and no dependencies beyond
the files in `assets/tesseract`.

- **Dictation**: copy `assets/voice-input.js`. It is `CP.voice.create(handlers)` with
  `start()`, `stop()`, `setLang(code)`. Language codes are `kn-IN`, `hi-IN`, `en-IN`. The
  `end` handler gives `{ text, lang, langLabel }`. Store `lang` next to the text, and do not
  translate it.
- **Reading**: copy `assets/ocr-engine.js` and the whole `assets/tesseract` folder, keeping
  the same relative path (the engine resolves `assets/tesseract/` from the page). Then call
  `CP.ocr.readDocument(canvas)` or `CP.ocr.readPlate(frameCanvas, note, fullSizeImage)`.
- **Plate crop and colour**: copy `assets/vehicle-plate.js`.

The two parsers are pure functions and can be lifted on their own:
`CP.parse.registration(text)` and `CP.parse.validity(text)`. They take raw OCR text and return
the value plus the line it came from.

React notes: the state lives in one object in `app.js` (`state.fields`), each field carrying
`{ value, source, confidence, confirmed, edited }`. In React that maps to one `useState` per
entry with the same shape. The confirm buttons call one function; the save gate is a pure
function over the same object (`buildChecks`), so it can move to a selector unchanged.

## Honest limits

- **Dictation quality depends on the browser.** Chrome and Edge have speech recognition;
  Firefox and Safari do not, and the page says so instead of leaving a dead button. Chrome
  sends the audio to its own speech service, so the audio leaves the device. Kannada and Hindi
  recognition is noticeably weaker than English, which is why the read back step exists.
- **The plate reader is OCR, not a vision model.** It finds the plate-shaped line in the frame,
  crops it, and reads it with Tesseract. It reads a plate and estimates a colour. It does not
  recognise make, model or body type, and it does not guess: if nothing readable comes back the
  field stays empty and the officer can drag a box over the plate to try again.
- **The document reader expects a clean print.** A straight, well lit photograph of the page
  works; a crumpled or angled one often does not, and then the fields are left empty rather
  than filled with a wrong value.
- **No translation.** The transcript is stored in the language spoken, with the language code.
  A translation, if it is ever added, belongs beside the original.

## Sample document

`assets/sample-rc.png` is a synthetic registration certificate made for this demo. It is not a
real document and says so on its face.

The sample vehicle photograph is "indian jeep" by Abdulla Al Muhairi, licensed CC BY 2.0, via
Wikimedia Commons: https://commons.wikimedia.org/wiki/File:IndianJeep5046367526.jpg
