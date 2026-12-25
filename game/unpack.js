/*
 * unpack.js — a worker: takes the top left corner out of many big pictures (data URLs), one after the other, and lets go of each at once. game.js, standAll().
 *   in: {w, h, L: [url, ...]}   out: [which, the corner's pixels] for each, then it ends
 */
self.onmessage = async e => {
  const {w, h, L} = e.data, c = new OffscreenCanvas(w, h), g = c.getContext('2d', {willReadFrequently: true});
  for (let k = 0; k < L.length; k++) {
    try {
      const s = atob(L[k].slice(L[k].indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      const m = await createImageBitmap(new Blob([b], {type: 'image/png'}), 0, 0, w, h); g.clearRect(0, 0, w, h); g.drawImage(m, 0, 0); m.close(); const d = g.getImageData(0, 0, w, h).data; self.postMessage([k, d.buffer], [d.buffer]);
    } catch (x) { self.postMessage([k, null]); }
  }
  self.close();
};
