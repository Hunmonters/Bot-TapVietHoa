import { parentPort, workerData } from 'node:worker_threads';
import { Resvg } from '@resvg/resvg-js';

interface WorkerInitData {
  fontFiles: string[];
  defaultFontFamily: string;
}

interface RenderRequestMessage {
  id: number;
  svg: string;
  exportWidth: number;
}

const init = (workerData || { fontFiles: [], defaultFontFamily: 'Be Vietnam Pro' }) as WorkerInitData;
const fontOptions = {
  fontFiles: Array.isArray(init.fontFiles) ? init.fontFiles : [],
  loadSystemFonts: !Array.isArray(init.fontFiles) || init.fontFiles.length === 0,
  defaultFontFamily: init.defaultFontFamily || 'Be Vietnam Pro',
};

if (parentPort) {
  parentPort.on('message', (msg: RenderRequestMessage) => {
    try {
      const resvg = new Resvg(msg.svg, {
        fitTo: { mode: 'width', value: msg.exportWidth },
        font: fontOptions,
      });
      const rendered = resvg.render();
      const pngBytes = rendered.asPng();
      const copy = Uint8Array.from(pngBytes);
      parentPort!.postMessage({ id: msg.id, ok: true, png: copy }, [copy.buffer]);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      parentPort!.postMessage({ id: msg.id, ok: false, error: errorMessage });
    }
  });
}
