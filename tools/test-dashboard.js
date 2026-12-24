/**
 * 仪表盘逻辑测试：零依赖，用一个极简 DOM stub 把 app.js 跑起来。
 * CI 里不需要浏览器/模拟器就能验证遥控器交互逻辑。
 *
 *   node tools/test-dashboard.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let focusedElement = null;

function makeElement(id, attrs) {
    return {
        id,
        attrs: attrs || {},
        textContent: '',
        className: '',
        hidden: false,
        children: [],
        listeners: {},
        focus() {
            focusedElement = this;
            (this.listeners.focus || []).forEach((fn) => fn({ type: 'focus' }));
        },
        appendChild(child) {
            this.children.push(child);
            return child;
        },
        addEventListener(type, fn) {
            (this.listeners[type] = this.listeners[type] || []).push(fn);
        },
        getAttribute(name) {
            return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
        }
    };
}

const byId = {
    time: makeElement('time'),
    date: makeElement('date'),
    'card-time': makeElement('card-time'),
    overlay: makeElement('overlay'),
    'overlay-title': makeElement('overlay-title'),
    'overlay-body': makeElement('overlay-body'),
    'overlay-close': makeElement('overlay-close')
};
byId.overlay.hidden = true;

const cards = [
    makeElement('card-0', { 'data-title': '时间', 'data-detail': '时钟每秒刷新一次。' }),
    makeElement('card-1', { 'data-title': '网络', 'data-detail': '占位数据。' }),
    makeElement('card-2', { 'data-title': '系统', 'data-detail': '占位数据。' })
];

const docListeners = {};
const document = {
    getElementById: (id) => byId[id] || null,
    querySelectorAll: (selector) => (selector === '.card' ? cards : []),
    addEventListener: (type, fn) => {
        docListeners[type] = fn;
    },
    createElement: (tag) => makeElement('created-' + tag),
    body: makeElement('body')
};

const appJs = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');

/** 起一个装好 app.js 的沙箱。 */
function createApp() {
    const sandbox = {
        document,
        Date,
        console,
        setInterval: () => 0,
        clearInterval: () => { }
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(appJs, sandbox, { filename: 'app.js' });
    return sandbox;
}

const sandbox = createApp();

const tests = [];
function test(name, fn) {
    tests.push([name, fn]);
}

/** 每个用例开始前把界面状态复位：用例之间互不影响。 */
function resetState() {
    byId.overlay.hidden = true;
    focusedElement = null;
    // 触发卡片自己的 focus 监听，把 app 内部的 current 复位到第 0 张
    cards[0].focus();
    focusedElement = null;
}

/* ---------------- 用例 ---------------- */

test('暴露了 tvKey / tvBack 两个宿主接口', () => {
    assert.strictEqual(typeof sandbox.tvKey, 'function');
    assert.strictEqual(typeof sandbox.tvBack, 'function');
});

test('加载后时钟已经被填上', () => {
    assert.match(byId.time.textContent, /^\d{2}:\d{2}$/);
    assert.match(byId['card-time'].textContent, /^\d{2}:\d{2}:\d{2}$/);
    assert.match(byId.date.textContent, /\d{4}年\d{1,2}月\d{1,2}日/);
});

test('右方向键把焦点移到下一张卡片', () => {
    focusedElement = null;
    sandbox.tvKey('RIGHT');
    assert.strictEqual(focusedElement, cards[1]);
});

test('左方向键从第一张卡片绕回最后一张', () => {
    focusedElement = null;
    sandbox.tvKey('LEFT');
    assert.strictEqual(focusedElement, cards[2]);
});

test('确认键打开对应卡片的浮层', () => {
    sandbox.tvKey('RIGHT');
    sandbox.tvKey('CENTER');
    assert.strictEqual(byId.overlay.hidden, false);
    assert.strictEqual(byId['overlay-title'].textContent, '网络');
    assert.strictEqual(byId['overlay-body'].textContent, '占位数据。');
});

test('浮层打开时返回键被网页消费', () => {
    sandbox.tvKey('CENTER');
    assert.strictEqual(byId.overlay.hidden, false);
    assert.strictEqual(sandbox.tvBack(), '1');
    assert.strictEqual(byId.overlay.hidden, true);
});

test('浮层关闭时返回键交回系统', () => {
    assert.strictEqual(sandbox.tvBack(), '0');
});

test('浮层里按确认键也能关掉', () => {
    sandbox.tvKey('RIGHT');
    sandbox.tvKey('CENTER');
    assert.strictEqual(byId.overlay.hidden, false);
    sandbox.tvKey('CENTER');
    assert.strictEqual(byId.overlay.hidden, true);
});

test('浏览器形态下键盘事件驱动同一套逻辑', () => {
    sandbox.__tvHost = false;
    focusedElement = null;
    let prevented = false;
    docListeners.keydown({ key: 'ArrowRight', preventDefault: () => { prevented = true; } });
    assert.strictEqual(prevented, true);
    assert.strictEqual(focusedElement, cards[1]);
});

test('APK 形态下网页不再自行响应键盘（避免和 Activity 重复触发）', () => {
    sandbox.__tvHost = true;
    focusedElement = null;
    docListeners.keydown({ key: 'ArrowRight', preventDefault: () => { } });
    assert.strictEqual(focusedElement, null);
    sandbox.__tvHost = false;
});

/* ---------------- 执行 ---------------- */

let failed = 0;
for (const [name, fn] of tests) {
    try {
        resetState();
        fn();
        console.log(`  ok   ${name}`);
    } catch (err) {
        failed++;
        console.error(`  FAIL ${name}\n       ${err.message}`);
    }
}

console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed === 0 ? 0 : 1);
