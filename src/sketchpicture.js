/* A PICTURE UNDER THE SKETCH, from the browser's side: a photograph of a
   paper plan, or a map to copy, made small enough to send, and read into a
   sketch plan by the vision model on the server (lib/sketchprompt.js). What
   comes back over the network is read again here and never trusted.

   Ported from the Rogue Trader builder's genai.js. */

import { readReading } from '../lib/sketchprompt.js';

function decode(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture would not open.')); };
    img.src = url;
  });
}

const canvasBlob = (c, type, quality) => new Promise((resolve, reject) =>
  c.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser would not encode it.'))), type, quality));

const base64Of = (blob) => new Promise((resolve) => {
  const fr = new FileReader();
  fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ''));
  fr.readAsDataURL(blob);
});

/* The picture as a JPEG at most 1600 px across (a few hundred KB, well inside
   what a serverless function accepts), with the image to draw and its shape. */
export async function pictureForSketch(file) {
  if (!file) throw new Error('No picture was chosen.');
  const src = await decode(file);
  const w = src.naturalWidth, h = src.naturalHeight;
  if (!w || !h) throw new Error('That picture would not open.');
  const k = Math.min(1, 1600 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  const jpeg = await canvasBlob(c, 'image/jpeg', 0.86);
  return { img: await decode(jpeg), data: await base64Of(jpeg), aspect: w / h, name: file.name || 'picture' };
}

export async function readSketchPicture({ data, source, note = '' }) {
  const res = await fetch('/api/generate-texture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'read_sketch', image: data, mime: 'image/jpeg', source, note })
  });
  if (!res.ok) {
    let why = res.status === 404
      ? 'Reading a picture needs the server: run the app with vercel dev, or deploy it.'
      : `The picture could not be read (${res.status}).`;
    try { why = (await res.json()).error || why; } catch { /* not json */ }
    throw new Error(why);
  }
  const body = await res.json();
  return readReading(body && body.reading);
}
