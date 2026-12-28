// What a picture of a screen says to a scanner. decode.mjs picture.png
import { readFileSync } from 'node:fs';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
prepareZXingModule({ overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm').buffer } });
const found = await readBarcodes(new Blob([readFileSync(process.argv[2])]), { formats: ['QRCode'], tryHarder: true });
console.log(found[0]?.text ?? '');
