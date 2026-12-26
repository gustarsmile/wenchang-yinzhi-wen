// @vitest-environment happy-dom
// 漢語拼音：由注音轉寫，讀音一律以注音為準；「標音」三選一的「拼音」
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, loadZhuyinFromDisk, memoryStorage } from './helpers/loadBook.js';
import { toPinyin, annotatePinyin, noteWithPinyin } from '../js/pinyin.js';
import { isHan } from '../js/zhuyin.js';
import { createApp } from '../js/app.js';
import { rawWithTerms } from '../js/ui/gloss.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { PREFS_KEY, SOURCE } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
const rawsOf = (c) => c.blocks.flatMap((b) => (b.type === 'list' ? b.items.map((t) => t.raw) : [b.raw]));
const raws = book.chapters.flatMap(rawsOf);

describe('toPinyin：注音音節轉成拼音', () => {
  const cases = {
    ㄓ: 'zhī', ㄖˋ: 'rì', ㄙ: 'sī', ㄦˊ: 'ér', ㄧ: 'yī', ㄧㄡˇ: 'yǒu', ㄧㄝˋ: 'yè', ㄧㄥˋ: 'yìng', ㄨˋ: 'wù', ㄨㄟˊ: 'wéi', ㄨㄣˊ: 'wén', ㄨㄥ: 'wēng',
    ㄩˊ: 'yú', ㄩㄢˋ: 'yuàn', ㄩㄥˋ: 'yòng', ㄩㄝ: 'yuē', ㄐㄩ: 'jū', ㄑㄩㄝ: 'quē', ㄒㄩㄝˊ: 'xué', ㄒㄩㄣˋ: 'xùn', ㄒㄩㄥ: 'xiōng', ㄋㄩˇ: 'nǚ', ㄌㄩˇ: 'lǚ', ㄌㄩㄝˋ: 'lüè',
    ㄌㄧㄡˊ: 'liú', ㄍㄨㄟ: 'guī', ㄕㄨㄣˋ: 'shùn', ㄓㄨㄥ: 'zhōng', ㄓㄨㄤˋ: 'zhuàng', ㄉㄧㄢˇ: 'diǎn', ㄏㄠˇ: 'hǎo', ㄓㄡˋ: 'zhòu', ㄍㄨㄛˋ: 'guò', ㄅㄛˊ: 'bó', '˙ㄉㄜ': 'de',
  };
  for (const [z, p] of Object.entries(cases)) it(`${z} → ${p}`, () => expect(toPinyin(z)).toBe(p));
  it('不是合法的音節回 null', () => {
    for (const bad of ['', 'ㄅㄆ', 'ˋ', 'tai', null]) expect(toPinyin(bad), String(bad)).toBeNull();
  });
});

describe('讀音以注音為準', () => {
  const readingOf = (sentence, ch) => {
    const raw = raws.find((r) => r.includes(sentence));
    return annotatePinyin(raw, zhuyin)[raw.indexOf(sentence) + sentence.indexOf(ch)];
  };
  const cases = [
    // 書的主人 2026-12-26 定案：這幾個字大陸的讀音不同，照注音（README「漢語拼音」一節有對照）
    ['錫汝以福', '錫', 'xí'],
    ['昔于公', '昔', 'xí'],
    ['涸轍之魚', '轍', 'chè'],
    ['救危', '危', 'wéi'],
    ['暴露', '暴', 'pù'],
    ['提攜', '攜', 'xī'],
    ['辱善良', '辱', 'rù'],
    ['德行', '行', 'xìng'],
    ['擁護', '擁', 'yǒng'],
  ];
  for (const [sentence, ch, want] of cases) it(`${sentence}：${ch} ${want}`, () => expect(readingOf(sentence, ch)).toBe(want));
});

describe('全書標拼音', () => {
  it('每個字都標得到，標點不標；「一」「不」標本調', () => {
    let total = 0;
    for (const raw of raws) {
      const marks = annotatePinyin(raw, zhuyin);
      expect(marks).toHaveLength(raw.length);
      [...raw].forEach((ch, i) => {
        if (isHan(ch)) { expect(marks[i], raw).toMatch(/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,6}$/); total += 1; } else expect(marks[i]).toBeNull();
        if (ch === '不') expect(marks[i]).toBe('bù');
        if (ch === '一') expect(marks[i]).toBe('yī');
      });
    }
    expect(total).toBe(SOURCE.chars);
  });
});

describe('註解裡的讀音補上拼音', () => {
  it('幾種寫法', () => {
    expect(noteWithPinyin('惡，音ㄨˋ，討厭的意思')).toBe('惡，音ㄨˋ（wù），討厭的意思');
    expect(noteWithPinyin('「騭」讀作ㄓˋ。')).toBe('「騭」讀作ㄓˋ（zhì）。');
    expect(noteWithPinyin('讀作ㄆㄧㄢˊ ㄓㄣ。')).toBe('讀作ㄆㄧㄢˊ ㄓㄣ（pián zhēn）。');
  });
  it('書裡每一處寫了注音的註解和導讀都補得到', () => {
    const texts = [...Object.values(book.glossary).map((g) => g.note), ...book.chapters.map((c) => c.lead)];
    let count = 0;
    for (const t of texts) {
      const n = (t.match(/[ㄅ-ㄩ˙ˊˇˋ]+(?: [ㄅ-ㄩ˙ˊˇˋ]+)*/g) || []).length;
      expect((noteWithPinyin(t).match(/[ㄅ-ㄩˊˇˋ]（[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü ]+）/g) || []).length, t).toBe(n);
      count += n;
    }
    expect(count).toBeGreaterThan(10);
  });
});

describe('「標音」三選一', () => {
  let root; let app; let storage;
  function boot({ saved } = {}) {
    app?.destroy();
    window.location.hash = '';
    document.body.textContent = '';
    root = document.body.appendChild(document.createElement('div'));
    storage = memoryStorage(saved ? { [PREFS_KEY]: JSON.stringify(saved) } : {});
    app = createApp({
      root, book, zhuyin, store: createStore(memoryStorage()), daily: createDaily(memoryStorage()),
      speech: createSpeech({ synth: undefined, Utterance: undefined }), prefs: createPrefs(storage), win: window,
    });
    app.render();
    app.go('ch/1');
  }
  const btn = (m) => root.querySelector(`[data-action="marks-${m}"]`);
  const pressed = () => ['off', 'zhuyin', 'pinyin'].filter((m) => btn(m)?.getAttribute('aria-pressed') === 'true');
  const firstRow = () => [...root.querySelectorAll('.sutra .raw rt')].slice(0, 4).map((n) => n.textContent);
  const PY = annotatePinyin(raws[0], zhuyin).filter(Boolean).slice(0, 4);
  beforeEach(() => boot());
  afterEach(() => { app.destroy(); app = null; });

  it('關、注音、拼音，永遠只有一個是選著的，預設是關', () => {
    expect([...root.querySelectorAll('.sutra .marks-btn')].map((b) => b.textContent)).toEqual(['關', '注音', '拼音']);
    expect(pressed()).toEqual(['off']);
    btn('pinyin').click();
    expect(pressed()).toEqual(['pinyin']);
    expect(firstRow()).toEqual(PY);
    btn('zhuyin').click();
    expect(pressed()).toEqual(['zhuyin']);
    expect(firstRow()[0]).toMatch(/[ㄅ-ㄩ]/);
    btn('off').click();
    expect(pressed()).toEqual(['off']);
    expect(root.querySelectorAll('ruby')).toHaveLength(0);
  });
  it('換行：一列一列的對句有分成一句一組，成段的經文沒有', () => {
    let rows = 0; let paragraphs = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      for (const line of root.querySelectorAll('.raw-line')) {
        const isRow = !!line.closest('.lamp-row, .seed-row');
        expect(!!line.querySelector('.phrase'), line.textContent).toBe(isRow);
        if (isRow) rows += 1; else paragraphs += 1;
      }
    }
    const blocks = book.chapters.flatMap((c) => c.blocks);
    expect(rows).toBe(blocks.filter((b) => b.type === 'list').flatMap((b) => b.items).length);
    expect(paragraphs).toBe(blocks.filter((b) => b.type !== 'list').length);
  });
  it('每一頁都標得到，拿掉拼音原文一字不差；換頁記得', () => {
    btn('pinyin').click();
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(pressed()).toEqual(['pinyin']);
      const items = rawsOf(ch);
      root.querySelectorAll('.sutra .raw').forEach((n, i) => {
        expect(n.querySelectorAll('ruby.py')).toHaveLength([...items[i]].filter(isHan).length);
        const copy = n.cloneNode(true);
        copy.querySelectorAll('rt').forEach((rt) => rt.remove());
        expect(copy.textContent).toBe(items[i]);
      });
    }
    expect(JSON.parse(storage.getItem(PREFS_KEY))).toEqual({ v: 1, marks: 'pinyin', scenario: false });
  });
  it('「僅供參考」的說明：開著標音才有一行小字，換頁也一樣；「關於本書」有完整的說明', () => {
    const note = () => root.querySelector('.marks-note');
    expect(note().hidden).toBe(true);
    for (const m of ['zhuyin', 'pinyin']) {
      btn(m).click();
      expect(note().hidden).toBe(false);
      expect(note().textContent).toBe('注音、拼音僅供參考。');
    }
    app.go('ch/2');
    expect(note().hidden).toBe(false);
    btn('off').click();
    expect(note().hidden).toBe(true);
    app.go('about');
    expect(root.textContent).toContain('注音和拼音僅供參考');
    expect(root.textContent).toContain('請以他們的讀法為準');
  });
  it('以前開著注音的人，進來還是注音', () => {
    boot({ saved: { v: 1, zhuyin: true } });
    expect(pressed()).toEqual(['zhuyin']);
  });
  it('點難詞，註解裡有拼音', () => {
    let seen = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      for (const t of root.querySelectorAll('.term')) {
        t.click();
        const text = root.querySelector('.gloss-note:not([hidden])').textContent;
        if (/[ㄅ-ㄩ]/.test(text)) { expect(text).toMatch(/[ㄅ-ㄩˊˇˋ]（[^）]+）/); seen += 1; }
        t.click();
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
});

describe('一行放不下時：對句整句換行，成段的經文照一般文字排', () => {
  const blocks = book.chapters.flatMap((c) => c.blocks);
  const rows = blocks.filter((b) => b.type === 'list').flatMap((b) => b.items);

  it('對句：每一列照標點分成一句一組，標音開、關都一樣，原文一字不差', () => {
    for (const { raw } of rows) {
      const { node, setReadings } = rawWithTerms(raw, [], {}, { phrases: true });
      const text = (n) => { const c = n.cloneNode(true); c.querySelectorAll('rt').forEach((rt) => rt.remove()); return c.textContent; };
      const want = raw.match(/[^，；：。？！]*[，；：。？！]/g);
      expect(want.join('')).toBe(raw);
      for (const readings of [null, annotatePinyin(raw, zhuyin), null]) {
        setReadings(readings, 'pinyin');
        expect([...node.children].every((n) => n.className === 'phrase')).toBe(true);
        expect([...node.children].map(text)).toEqual(want);
      }
    }
  });
  it('對句裡的難詞留在它那一句裡面，不會被切開', () => {
    for (const { raw, terms = [] } of rows) {
      const { node } = rawWithTerms(raw, terms, book.glossary, { phrases: true });
      expect(node.textContent).toBe(raw);
      expect(node.querySelectorAll('.term')).toHaveLength(terms.length);
      expect([...node.querySelectorAll('.term')].every((t) => t.parentElement.className === 'phrase')).toBe(true);
    }
  });
});
