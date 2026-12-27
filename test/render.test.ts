import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {extendFontsModal} from '../dist/gui-fonts-modal.js';
import PaintFontsButton from '../dist/paint-fonts-button.js';
import webFontDialogs from '../dist/web-font-dialogs.js';
import {webFontOwnsKeyEvent, webFonts} from '../dist/web-fonts.js';

const intl = {formatMessage: (message: {defaultMessage: string}) => message.defaultMessage};

test('the Paint Editor fonts button appears only when the host can open the fonts dialog', () => {
    assert.equal(renderToStaticMarkup(React.createElement(PaintFontsButton, {intl})), '');
    const markup = renderToStaticMarkup(React.createElement(PaintFontsButton, {intl, onOpen() {}}));
    assert.match(markup, /class="tw-paint-fonts-button"/);
    assert.match(markup, /aria-haspopup="dialog"/);
    assert.match(markup, />Fonts…</);
});

test('the dialogs speak the editor language', () => {
    const {WebFontButton, webFontLabel} = webFontDialogs;
    assert.match(renderToStaticMarkup(React.createElement(WebFontButton, {locale: 'en'})), />Add a web font</);
    assert.match(renderToStaticMarkup(React.createElement(WebFontButton, {locale: 'ja-JP'})), />Web フォントを追加</);
    assert.equal(webFontLabel('ja'), 'Web フォント');
});

test('keys typed in the font dialogs stay with them', () => {
    const inside = {closest: (selector: string) => selector === '[data-plus-web-fonts]' ? {} : null};
    assert.equal(webFontOwnsKeyEvent({target: inside}), true);
    assert.equal(webFontOwnsKeyEvent({target: {closest: () => null}}), false);
    assert.equal(webFontOwnsKeyEvent(null), false);
    assert.ok(webFonts.every(font => font.path.startsWith('/s/')));
});

const actionsOf = (markup: string) => [...markup.matchAll(/<button type="(?:button|submit)" data-dialog-action="(\w+)"[^>]*>([^<]*)</g)]
    .map(([, action, label]) => [action, label]);

for (const [locale, back, add, decline, allow] of [
    ['ja', '戻る', 'Web フォントを追加', '代替フォントで開く', '読み込む'],
    ['en', 'Back', 'Add a web font', 'Open with fallback fonts', 'Load fonts']
]) {
    test(`${locale}: the add form ends with back on the left and add on the right`, () => {
        const markup = renderToStaticMarkup(React.createElement(webFontDialogs.WebFontForm,
            {manager: {} as never, locale, onClose() {}}));
        // The form is a screen inside the GUI's fonts modal: “back” returns to the font list, it does not close.
        assert.deepEqual(actionsOf(markup), [['cancel', back], ['confirm', add]]);
        assert.match(markup, /class="tw-web-font-dialog__actions tw-plus-dialog-actions"/);
    });

    test(`${locale}: the approval puts declining on the left, the GUI frame's × declines too`, () => {
        let request: (() => void) | undefined;
        const answers: boolean[] = [];
        const DialogFrame = ({contentLabel, onRequestClose, children}: {contentLabel: string; onRequestClose(): void; children?: React.ReactNode}) => {
            request = onRequestClose;
            return React.createElement('section', {'aria-label': contentLabel}, children);
        };
        const markup = renderToStaticMarkup(React.createElement(webFontDialogs.WebFontApproval,
            {families: ['Press Start 2P'], locale, DialogFrame, onComplete: (approved: boolean) => answers.push(approved)}));
        assert.deepEqual(actionsOf(markup), [['cancel', decline], ['confirm', allow]]);
        // No close button of its own: the GUI frame's × is the only one.
        assert.equal((markup.match(/<button/g) || []).length, 2);
        request!();
        assert.deepEqual(answers, [false]);
    });
}

test('the GUI\'s fonts window offers web fonts, and names them in its list', () => {
    const h = React.createElement as any;
    const Message = ({id}: {id: string}) => h('span', null, id);
    class Row extends React.Component<any> {
        render () {
            const {name, system} = this.props;
            return h('div', null, h('b', null, name), h('i', null, system ? h(Message, {id: 'tw.fonts.system'}) : '12 KB'));
        }
    }
    // As react-intl does it.
    const ManageFont = Object.assign((props: any) => h(Row, {...props, intl: {locale: 'en'}}), {WrappedComponent: Row});
    const AddFont = () => h('p', null, 'GUI form');
    const FontsModal = (props: any) => h('main', null,
        props.screen === '' ? h('div', null,
            h('button', {onClick: props.onOpenSystemFonts}, 'System'),
            h('button', {className: 'open', onClick: props.onOpenCustomFonts}, 'File')) : h(AddFont, {fontManager: props.fontManager}),
        props.screen === '' && props.fonts.map((font: any, index: number) =>
            h(ManageFont, {key: index, ...font, webFont: undefined, index, fontManager: props.fontManager})));
    const Extended = extendFontsModal(FontsModal);
    const draw = (screen: string, component: any = Extended) => renderToStaticMarkup(h(component, {
        screen, intl: {locale: 'ja'}, fontManager: {}, onClose() {}, onOpenSystemFonts() {}, onOpenCustomFonts() {},
        fonts: [{name: 'Web', system: true, webFont: {}}, {name: 'Arial', system: true}, {name: 'File', system: false}]
    }));
    const list = draw('');
    assert.match(list, /<button>System<\/button><button type="button" class="open">Web フォントを追加<\/button>/);
    assert.match(list, /<b>Web<\/b><i>Web フォント<\/i>.*<b>Arial<\/b><i><span>tw\.fonts\.system<\/span><\/i>.*<b>File<\/b><i>12 KB<\/i>/);
    assert.match(draw('custom'), /tw-web-font-dialog__form/);
    assert.equal(draw('system'), draw('system', FontsModal));
});
