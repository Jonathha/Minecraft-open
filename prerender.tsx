import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import { OpenWorldModal } from './src/components/OpenWorldModal';

const menu = renderToString(
  <OpenWorldModal standalone isOpen onClose={() => {}} onCreateWorld={() => {}} onLoadWorld={() => {}} />
);
const html = fs.readFileSync('dist/index.html', 'utf8')
  .replace('<div id="root"></div>', () => `<div id="root">${menu}</div>`)
  .replace(/<title>.*?<\/title>/, '<title>Mundo Aberto</title>');
if (!html.includes('btn-ow-create-start')) throw new Error('Menu do Mundo Aberto ausente');
fs.mkdirSync('dist/jogar', { recursive: true });
fs.writeFileSync('dist/jogar/index.html', html);
