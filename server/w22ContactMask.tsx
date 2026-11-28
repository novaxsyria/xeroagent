import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom';
import { WwiEvacuation } from '../src/episode/WwiEvacuation';
import { EpisodeStage } from '../src/episode/EpisodeStage';

const width = 960;
const height = 540;
const serializer = new XMLSerializer();

function alpha(element: Element) {
  let svg = serializer.serializeToString(element);
  for (let ancestor = element.parentNode; ancestor?.nodeType === 1; ancestor = ancestor.parentNode) {
    const transform = (ancestor as Element).getAttribute('transform');
    if (transform) svg = `<g transform="${transform}">${svg}</g>`;
  }
  const root = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="${width}" height="${height}">${svg}</svg>`;
  return new Resvg(root, { font: { loadSystemFonts: false } }).render().pixels;
}

export function captureW22Mask(t: number, lt: number, offset: number) {
  const markup = renderToStaticMarkup(offset === 0
    ? <EpisodeStage episodeId="wwi-homecoming" t={t} showSubtitles={false} />
    : <svg xmlns="http://www.w3.org/2000/svg"><WwiEvacuation t={t} lt={lt} patientOffset={offset} /></svg>);
  return rasterContactMask(markup, 'data-evacuation-role', 'yusuf');
}

export function rasterContactMask(markup: string, roleAttribute: string, role: string, cropWidth = 248, cropHeight = 112) {
  const svg = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const patient = Array.from(svg.getElementsByTagName('g'))
    .find((element) => element.getAttribute(roleAttribute) === role);
  const torso = patient && Array.from(patient.getElementsByTagName('g'))
    .find((element) => element.getAttribute('data-layer') === 'torso');
  const surface = Array.from(svg.getElementsByTagName('rect'))
    .find((element) => element.hasAttribute('data-contact-surface'));
  if (!torso || !surface) throw new Error('Contact audit needs both a character and a support surface');

  // Render the elements independently so overlapping pixels keep both IDs,
  // even where the patient visually occludes the stretcher.
  const body = alpha(torso);
  const deck = alpha(surface);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4 + 3;
      if (body[i] < 128 && deck[i] < 128) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (left > right) throw new Error('Contact shapes are outside of the frame');
  if (right - left + 1 > cropWidth || bottom - top + 1 > cropHeight) {
    throw new Error('Contact shapes exceed the diagnostic crop');
  }
  const cropX = Math.min(left, width - cropWidth);
  const cropY = Math.min(top, height - cropHeight);
  const pixels = new Uint8Array(cropWidth * cropHeight);
  for (let y = 0; y < cropHeight; y++) {
    for (let x = 0; x < cropWidth; x++) {
      const i = ((y + cropY) * width + x + cropX) * 4 + 3;
      pixels[y * cropWidth + x] = Number(body[i] >= 128) + 2 * Number(deck[i] >= 128);
    }
  }
  return { width: cropWidth, height: cropHeight, pixels };
}
