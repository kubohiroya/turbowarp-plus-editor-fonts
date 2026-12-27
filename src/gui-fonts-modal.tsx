// SPDX-License-Identifier: MPL-2.0
/**
 * Web fonts in the GUI's fonts window. The GUI draws its own window; this takes the drawn elements, finds the parts by
 * the handlers and props they carry, and puts the web fonts there. A part that is not found stays as the GUI drew it.
 */
import React from 'react';
import dialogs from './web-font-dialogs.js';

type Element = React.ReactElement<any>;
type Row = new (props: any) => React.Component<any>;

const replace = (node: any, change: (element: Element) => React.ReactNode | undefined): any => {
    if (Array.isArray(node)) return node.map(child => replace(child, change));
    if (!React.isValidElement<any>(node)) return node;
    const changed = change(node);
    if (changed !== undefined) return changed;
    const {children} = node.props;
    if (typeof children !== 'object' || !children) return node;
    const next = replace(children, change);
    return Array.isArray(next) ? React.cloneElement(node, undefined, ...next) : React.cloneElement(node, undefined, next);
};

/** Offer web fonts in the place of fonts from a file, and name them as such in the list. */
export function extendFontsModal (FontsModal: React.FunctionComponent<any>) {
    let labelled: {row: Row; WebFontRow: Row} | undefined;
    const rowWithLabel = (row: Row) => {
        if (labelled?.row !== row) {
            labelled = {row, WebFontRow: class extends row {
                // The GUI holds a web font as a system font, so that Scratch opens the project with the fallback font.
                render () {
                    return replace(super.render(), ({props}) => props.id === 'tw.fonts.system' ?
                        dialogs.webFontLabel(this.props.intl.locale) : undefined);
                }
            }};
        }
        return labelled!.WebFontRow;
    };
    const FontsModalWithWebFonts = (props: any) => {
        const {intl, fontManager, onClose, onOpenCustomFonts, screen, fonts} = props;
        return replace(FontsModal(props), ({type, key, props: part}) => {
            if (part.onClick && part.onClick === onOpenCustomFonts) {
                return <dialogs.WebFontButton key={key} className={part.className} locale={intl.locale} onClick={onOpenCustomFonts} />;
            }
            if (!part.fontManager) return undefined;
            if (screen === 'custom') return <dialogs.WebFontForm manager={fontManager} locale={intl.locale} onClose={onClose} />;
            const row: Row | undefined = (type as any).WrappedComponent;
            if (!row || !fonts[part.index]?.webFont) return undefined;
            const WebFontRow = rowWithLabel(row);
            return <WebFontRow key={key} {...part} intl={intl} />;
        });
    };
    return Object.assign(FontsModalWithWebFonts, {propTypes: FontsModal.propTypes, defaultProps: FontsModal.defaultProps});
}
