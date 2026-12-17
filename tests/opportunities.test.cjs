const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = fs.existsSync(path.join(__dirname, 'opportunities.html')) ? __dirname : path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const utils = read('opportunity-utils.js');
const inline = name => [...read(name).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.trim()).join('\n');
const fixture = [
  { Title: 'O\'Reilly "Robotics" & <science>', Category: 'Course', Description: 'Learn <b>literally</b>', Region: 'South Wales, North Wales', YearGroup: '12, 13', Deadline: '01/12/2099', Link: 'https://example.org/robotics' },
  { Title: 'Expired competition', Category: 'Competition', Region: 'South Wales', YearGroup: '12', Deadline: '01/01/2000', Link: 'https://example.org/old' },
  { Title: 'Rolling engineering', Category: 'Apprenticeship', Region: 'North Wales', YearGroup: '13', Deadline: 'Rolling', Link: 'https://example.org/rolling' },
  { Title: 'Invalid URL listing', Category: 'Scholarship', Region: 'Remote', YearGroup: '11', Deadline: 'TBC', Link: 'javascript:void(0)' },
  { Title: 'Past summer event', Category: 'Course', Region: 'South Wales', YearGroup: '12', Deadline: 'Summer 2000', Link: 'https://example.org/past' }
];

function harness() {
  const elements = new Map(), storage = new Map(), documentEvents = {};
  function element(id) {
    if (elements.has(id)) return elements.get(id);
    const classes = new Set(), attributes = {}, listeners = {};
    const e = {
      innerHTML: '', textContent: '', value: '', checked: false, dataset: {}, listeners, attributes,
      classList: {
        add: (...v) => v.forEach(x => classes.add(x)),
        remove: (...v) => v.forEach(x => classes.delete(x)),
        contains: v => classes.has(v),
        toggle: (v, force = !classes.has(v)) => { if(force) classes.add(v); else classes.delete(v); return force; }
      },
      setAttribute: (k,v) => attributes[k] = String(v),
      addEventListener: (type,fn) => listeners[type] = fn,
      closest() { return this; }
    };
    Object.defineProperty(e, 'className', { get:()=>[...classes].join(' '), set:v=>{classes.clear();v.split(/\s+/).forEach(x=>classes.add(x))} });
    elements.set(id,e);
    return e;
  }
  const context = {
    console, URL, Intl, Date,
    document: {
      getElementById: element,
      querySelector: element,
      querySelectorAll: () => [],
      addEventListener: (name,fn) => documentEvents[name] = fn
    },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k,v) => storage.set(k,String(v))
    },
    Papa: {
      parse: (_url, opts) => {
        if(context.failLoad) opts.error();
        else opts.complete({ meta: { fields: ['Title','Category','Description','Region','YearGroup','Deadline','Link'] }, data: fixture });
      }
    }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(utils, context);
  const evaluate = code => vm.runInContext(code,context);
  const trigger = (id,type,event={}) => element(id).listeners[type](event);
  return { context, element, documentEvents, evaluate, trigger };
}

const h = harness();
h.evaluate(inline('opportunities.html'));
const { element, evaluate, trigger } = h;
const count = () => evaluate('filteredOpportunities.length');
assert.equal(count(), 3);
assert.match(element('results-count').textContent, /3 listings/);
assert.match(element('opportunities-container').innerHTML, /&lt;science&gt;/);
assert.doesNotMatch(element('opportunities-container').innerHTML, /<science>|href="javascript:/);
assert.match(element('opportunities-container').innerHTML, /Provider link unavailable/);
assert.doesNotMatch(element('opportunities-container').innerHTML, /onclick="saveTL/);
assert.match(element('region-filters').innerHTML, /data-region="North Wales"/);
assert.doesNotMatch(element('region-filters').innerHTML, /data-region="South Wales, North Wales"/);
console.log('PASS: closed-date/season exclusion, escaping, invalid URL handling, normalized regions');

element('include-closed').checked = true;
trigger('include-closed','change');
assert.equal(count(),5);
evaluate("state.regions.add('North Wales'); applyFilters()");
assert.equal(count(),2);
trigger('search-input','input',{target:{value:'rolling'}});
assert.equal(count(),1);
trigger('clear-filters','click');
assert.equal(count(),3);
assert.equal(element('include-closed').checked,false);
evaluate("state.years.add('Year 12'); applyFilters()");
assert.equal(count(),1);
trigger('clear-filters','click');
console.log('PASS: closed toggle, regional/year filtering, search and reset');

const statuses = JSON.parse(evaluate("JSON.stringify(['17/12/2026','18/12/2026','16/12/2026','31/02/2027','Rolling','Summer 2026'].map(d=>calculateUrgency(d,new Date('2026-12-17T12:00:00Z')).text))"));
assert.deepEqual(statuses,['Deadline today','1 day','Past deadline','Check provider','Rolling · verify','Past season']);
console.log('PASS: UK date boundary and invalid date handling');

const button = element('test-save-button');button.dataset.saveIndex='0';
trigger('opportunities-container','click',{target:button});
assert.equal(button.attributes['aria-pressed'],'true');
trigger('view-grid','click');
assert.match(element('opportunities-container').innerHTML,/data-save-index="0" aria-pressed="true"/);
trigger('opportunities-container','click',{target:button});
assert.equal(button.attributes['aria-pressed'],'false');
assert.deepEqual(JSON.parse(h.context.localStorage.getItem('mySTEMTimeline')),[]);
h.context.failLoad=true;evaluate('loadData()');
assert.equal(element('load-error').classList.contains('hidden'),false);
assert.equal(element('opportunities-container').classList.contains('hidden'),true);
trigger('view-list','click');
assert.equal(element('results-count').textContent,'Could not load listings');
assert.equal(element('empty-state').classList.contains('hidden'),true);
assert.equal(element('opportunities-container').classList.contains('hidden'),true);
h.context.failLoad=false;trigger('retry-load','click');
assert.equal(count(),3);
assert.equal(element('load-error').classList.contains('hidden'),true);
console.log('PASS: save/unsave, grid state retention, load failure and retry');

const t = harness();
t.context.localStorage.setItem('mySTEMTimeline',JSON.stringify([
  { title:'Old',deadline:'01/01/2000',category:'Course',link:'https://example.org/old' },
  { title:'Soon & <literal>',deadline:'01/01/2099',category:'Course',link:'https://example.org/soon' },
  { title:'Rolling',deadline:'Rolling',category:'Course',link:'javascript:void(0)' }
]));
t.evaluate(inline('timeline.html'));t.documentEvents.DOMContentLoaded();
const timeline=t.element('timeline-container');
assert.ok(timeline.innerHTML.indexOf('Soon &amp; &lt;literal&gt;') < timeline.innerHTML.indexOf('>Old<'));
assert.doesNotMatch(timeline.innerHTML,/<literal>|href="javascript:/);
assert.match(timeline.innerHTML,/data-remove-index="1"/);
const remove=t.element('test-remove-button');remove.dataset.removeIndex='1';
t.trigger('timeline-container','click',{target:remove});
assert.deepEqual(JSON.parse(t.context.localStorage.getItem('mySTEMTimeline')).map(x=>x.title),['Old','Rolling']);
assert.equal(t.element('stat-total').textContent,2);
t.context.localStorage.setItem('mySTEMTimeline','not valid json');
t.evaluate('renderTimeline()');
assert.match(timeline.innerHTML,/No saved opportunities yet/);
console.log('PASS: timeline order, correct-item removal, safe rendering and corrupt storage recovery');
console.log('All deterministic tests passed (VM harness; full browser and live-feed validation still required).');
