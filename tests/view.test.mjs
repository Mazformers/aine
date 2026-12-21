import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderStep } from '../src/js/builder/view.js';
import { createBuilder } from '../src/js/builder/state.js';

const count = (html, re) => (html.match(re) || []).length;

test('the shape step offers eleven choices and no Back', () => {
  const html = renderStep(createBuilder().state());
  assert.equal(count(html, /data-choose="shape:/g), 11);
  assert.ok(html.includes('Begin with a shape'));
  assert.ok(!html.includes('data-action="back"'));
});

test('later steps have Back and mark the chosen option', () => {
  const b = createBuilder({ shape: 'oval' });
  b.choose('size', '1-1.5');
  const html = renderStep(b.state());
  assert.ok(html.includes('data-action="back"'));
  assert.match(html, /data-choose="size:1-1\.5"[^>]*aria-pressed="true"/);
  assert.match(html, /data-choose="size:2-3"[^>]*aria-pressed="false"/);
});

test('the about step asks the right questions', () => {
  const b = createBuilder({ shape: 'oval' });
  b.goTo('about');
  const html = renderStep(b.state());
  for (const id of ['name', 'email', 'wearsNow', 'date', 'notes']) assert.match(html, new RegExp(`id="${id}"`));
  assert.ok(html.includes('What do they wear now?'));
  assert.ok(html.includes('Is there a date?'));
  assert.ok(html.includes('role="alert"'));
  assert.ok(html.includes('Send your brief'));
});

test('no shape means no price yet', () => {
  assert.ok(renderStep(createBuilder().state()).includes('Choose a shape to see a guide price.'));
});

test('the sent step thanks them', () => {
  const b = createBuilder({ shape: 'oval' });
  b.goTo('sent');
  const html = renderStep(b.state());
  assert.ok(html.includes('Received.'));
  assert.ok(html.includes('Nothing is owed until you approve a render.'));
});

test('typed answers survive a re-render, escaped', () => {
  const b = createBuilder({ shape: 'oval' });
  b.goTo('about');
  b.setAbout({ name: 'Sam <b>', email: 'sam@example.com' });
  const html = renderStep(b.state(), { error: 'Your brief did not send.' });
  assert.ok(html.includes('value="Sam &lt;b&gt;"'));
  assert.ok(html.includes('Your brief did not send.'));
});

test('the page is phone ready', async () => {
  const html = await readFile('src/design.html', 'utf8');
  assert.ok(html.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
  assert.ok(html.includes('id="builder-drawing"'));
  assert.ok(html.includes('id="builder-panel"'));
});
