import assert from 'node:assert/strict';
import test from 'node:test';
import { measure } from '../src/kit/measure.ts';

const met = (task: string, result: string) => measure(task, result).checks.map((c) => c.met);
const spoiled = (task: string, result: string) => measure(task, result).spoiled;

test('an empty, refused, copied or unfinished result is spoiled', () => {
  assert.match(spoiled('Write a poem', '')!, /empty/);
  assert.match(spoiled('Write a poem', 'null')!, /empty/);
  assert.match(spoiled('github', 'github')!, /repeats the task/);
  assert.match(spoiled('Translate "good morning" into French', 'Translate "good morning" into French.')!, /repeats the task/);
  assert.match(spoiled('Write a poem', "I'm sorry, but I can't help with that.")!, /declines/);
  assert.match(spoiled('Write a product description', 'TODO: write this later')!, /placeholder/);
  assert.match(spoiled('Write a product description', 'Lorem ipsum dolor sit amet, consectetur.')!, /placeholder/);
  assert.equal(spoiled('Explain why the bank refused', "The bank said: I'm sorry, I can't help with that. It refused because the account was frozen."), undefined);
  assert.equal(spoiled('Is 7 prime? Answer yes or no.', 'yes'), undefined);
  assert.equal(spoiled('Repeat the word hello', 'hello'), undefined);
});

test('counts words, sentences and list items', () => {
  assert.deepEqual(met('Describe tea in exactly 5 words', 'A warm and calming drink'), [true]);
  assert.deepEqual(met('Describe tea in exactly 5 words', 'A warm drink'), [false]);
  assert.deepEqual(met('Summarise in 10 words or fewer', 'Sales rose, costs fell and the profit doubled in one single year'), [false]);
  assert.deepEqual(met('Summarise in under 50 words', 'Short.'), [true]);
  assert.deepEqual(met('Write at least three sentences about tea', 'Tea is old. Dr. Lee says it costs 3.5 dollars. People love it!'), [true]);
  assert.deepEqual(met('Write one sentence about tea', 'Tea is old. People love it.'), [false]);
  assert.deepEqual(met('List three fruits', '1. Apple\n2. Pear\n3. Plum'), [true]);
  assert.deepEqual(met('List 3 fruits', '- Apple\n- Pear'), [false]);
  assert.deepEqual(met('Name five colours', 'red, green, blue, pink and grey'), [true]);
  assert.deepEqual(met('Reply in at most 20 characters', 'This reply is far too long.'), [false]);
  assert.deepEqual(met('Write 100 words about tea', 'Tea. '.repeat(100)), [true]);
  assert.deepEqual(met('Write 100 words about tea', 'Tea. '.repeat(40)), [false]);
});

test('a number in the task that is not a limit is left alone', () => {
  assert.deepEqual(met('Translate these 3 words: cat, dog, cow', 'chat, chien, vache'), []);
  assert.deepEqual(met('The report has 200 words. What is its topic?', 'Tea.'), []);
});

test('checks JSON, keys, wanted and unwanted words', () => {
  assert.deepEqual(met('Return JSON with keys name and age', '{"name":"Ana","age":3}'), [true, true]);
  assert.deepEqual(met('Return JSON with keys name and age', '```json\n{"name":"Ana"}\n```'), [true, false]);
  assert.deepEqual(met('Return valid JSON', 'name: Ana'), [false]);
  assert.deepEqual(met('Write a slogan that includes the word "fresh"', 'Always Fresh bread'), [true]);
  assert.deepEqual(met('Write a slogan. Do not use the word "cheap".', 'Cheap and good'), [false]);
  assert.deepEqual(met('Write a line that starts with "Once" and ends with "end."', 'Once there was an end.'), [true, true]);
  assert.deepEqual(met('Is 7 prime? Answer yes or no.', 'Yes'), [true]);
  assert.deepEqual(met('Is 7 prime? Answer only yes or no.', 'It depends'), [false]);
  assert.deepEqual(met('Write it in all caps', 'HELLO THERE'), [true]);
});

test('redoes the sum and the sorting', () => {
  assert.deepEqual(met('What is 17 * 23?', '17 x 23 = 391'), [true]);
  assert.deepEqual(met('What is 17 * 23?', 'The answer is 381.'), [false]);
  assert.deepEqual(met('Calculate 1000 * 1.5', '1,500'), [true]);
  assert.deepEqual(met('What is 10 / 3?', 'About 3.33'), [true]);
  assert.deepEqual(met('Sort these numbers in ascending order: 5, 3, 9, 1', '1, 3, 5, 9'), [true]);
  assert.deepEqual(met('Sort these numbers in descending order: 5, 3, 9, 1', '1, 3, 5, 9'), [false]);
  assert.deepEqual(met('Sort alphabetically: pear, apple, fig', 'apple, fig, pear'), [true]);
});
