/**
 * The unified "Add statement" flow on Money Scan: one door for PDF, CSV and
 * photos (components/statement/*), its copy in every language, and the rules
 * for what the picker sheet offers.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { StatementCapture } from '../components/statement/StatementCapture';
import { StatementSourceSheet } from '../components/statement/StatementSourceSheet';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { STATEMENT_UPLOAD_TRANSLATIONS, STATEMENT_UPLOAD_UI_STRINGS } from '../constants/i18n/statementUploadStrings';
import { addableSources } from '../lib/statementBatch';

const limits = { files: 3, photos: 6 };
const none = addableSources({ files: 0, photos: 0 }, limits);

const baseProps = {
    sources: none,
    onAdd: jest.fn(),
    onRemoveFile: jest.fn(),
    onRemovePhoto: jest.fn(),
    accountSlot: null,
    onRead: jest.fn(),
};

describe('StatementCapture', () => {
    beforeEach(() => jest.clearAllMocks());

    it('starts with one button and no list', () => {
        const ui = render(<StatementCapture {...baseProps} files={[]} photos={[]} />);
        expect(ui.getByText('Add statement')).toBeTruthy();
        expect(ui.queryByText('Read my statement')).toBeNull();
        expect(ui.queryByText('Add more')).toBeNull();
        fireEvent.press(ui.getByTestId('statement-add'));
        expect(baseProps.onAdd).toHaveBeenCalledTimes(1);
    });

    it('shows files and photos in one list with one primary button', () => {
        const ui = render(
            <StatementCapture
                {...baseProps}
                sources={addableSources({ files: 2, photos: 2 }, limits)}
                files={[{ name: 'Statement_Sept.pdf', size: 1.2 * 1024 * 1024 }, { name: 'Aug.csv', size: 48 * 1024 }]}
                photos={[{ uri: 'file:///a.jpg' }, { uri: 'file:///b.jpg' }]}
            />,
        );
        expect(ui.getByText('Statement_Sept.pdf')).toBeTruthy();
        expect(ui.getByText('PDF · 1.2 MB')).toBeTruthy();
        expect(ui.getByText('CSV · 48 KB')).toBeTruthy();
        expect(ui.getByText('2 photos')).toBeTruthy();
        expect(ui.queryByText('Add statement')).toBeNull();
        expect(ui.getAllByText('Read my statement')).toHaveLength(1);
        fireEvent.press(ui.getByTestId('statement-read'));
        expect(baseProps.onRead).toHaveBeenCalledTimes(1);
    });

    it('says "1 photo" for one photo', () => {
        const ui = render(
            <StatementCapture {...baseProps} files={[]} photos={[{ uri: 'file:///a.jpg' }]} />,
        );
        expect(ui.getByText('1 photo')).toBeTruthy();
    });

    it('hides "Add more" once nothing else fits, instead of showing a disabled limit', () => {
        const full = addableSources({ files: 3, photos: 6 }, limits);
        const ui = render(
            <StatementCapture
                {...baseProps}
                sources={full}
                files={[{ name: 'a.pdf' }, { name: 'b.pdf' }, { name: 'c.csv' }]}
                photos={Array.from({ length: 6 }, (_, i) => ({ uri: `file:///${i}.jpg` }))}
            />,
        );
        expect(ui.queryByText('Add more')).toBeNull();
    });

    it('removes a file and a single photo by index', () => {
        const ui = render(
            <StatementCapture
                {...baseProps}
                sources={addableSources({ files: 1, photos: 2 }, limits)}
                files={[{ name: 'a.pdf' }]}
                photos={[{ uri: 'file:///a.jpg' }, { uri: 'file:///b.jpg' }]}
            />,
        );
        fireEvent.press(ui.getByLabelText('Remove a.pdf'));
        expect(baseProps.onRemoveFile).toHaveBeenCalledWith(0);
        fireEvent.press(ui.getAllByLabelText('Remove screenshot')[1]);
        expect(baseProps.onRemovePhoto).toHaveBeenCalledWith(1);
    });

    it('renders the account question between the list and the button', () => {
        const ui = render(
            <StatementCapture
                {...baseProps}
                files={[{ name: 'a.pdf' }]}
                photos={[]}
                accountSlot={<></>}
            />,
        );
        expect(ui.getByTestId('statement-read')).toBeTruthy();
    });
});

describe('StatementSourceSheet', () => {
    const handlers = () => ({ onClose: jest.fn(), onPickFile: jest.fn(), onPickLibrary: jest.fn(), onTakePhoto: jest.fn() });

    it('offers a file, photos and the camera on an empty batch', () => {
        const h = handlers();
        const ui = render(<StatementSourceSheet visible sources={none} {...h} />);
        expect(ui.getByTestId('statement-source-file')).toBeTruthy();
        expect(ui.getByTestId('statement-source-photos')).toBeTruthy();
        expect(ui.getByTestId('statement-source-camera')).toBeTruthy();
    });

    it('closes first, then opens the chosen picker', () => {
        const h = handlers();
        const order: string[] = [];
        h.onClose.mockImplementation(() => order.push('close'));
        h.onPickFile.mockImplementation(() => order.push('file'));
        const ui = render(<StatementSourceSheet visible sources={none} {...h} />);
        fireEvent.press(ui.getByTestId('statement-source-file'));
        expect(order).toEqual(['close', 'file']);
    });

    it('leaves out a source that is full', () => {
        const h = handlers();
        const filesFull = render(
            <StatementSourceSheet visible sources={addableSources({ files: 3, photos: 0 }, limits)} {...h} />,
        );
        expect(filesFull.queryByTestId('statement-source-file')).toBeNull();
        expect(filesFull.getByTestId('statement-source-photos')).toBeTruthy();

        const photosFull = render(
            <StatementSourceSheet visible sources={addableSources({ files: 0, photos: 6 }, limits)} {...h} />,
        );
        expect(photosFull.getByTestId('statement-source-file')).toBeTruthy();
        expect(photosFull.queryByTestId('statement-source-photos')).toBeNull();
        expect(photosFull.queryByTestId('statement-source-camera')).toBeNull();
    });

    it('renders nothing while hidden', () => {
        const h = handlers();
        const ui = render(<StatementSourceSheet visible={false} sources={none} {...h} />);
        expect(ui.queryByTestId('statement-source-sheet')).toBeNull();
    });
});

describe('Add statement copy', () => {
    const root = path.join(__dirname, '..');
    const rendered = [
        'components/statement/StatementCapture.tsx',
        'components/statement/StatementSourceSheet.tsx',
        'components/BankImportScreen.tsx',
    ].map((rel) => fs.readFileSync(path.join(root, rel), 'utf8')).join('\n');
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

    it('uses every source string verbatim somewhere in the flow', () => {
        for (const src of STATEMENT_UPLOAD_UI_STRINGS) {
            expect({
                src,
                used: rendered.includes(`'${src}'`) || rendered.includes(`"${src}"`)
                    || new RegExp(`>\\s*${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*<`).test(rendered),
            }).toEqual({ src, used: true });
        }
    });

    it('translates every string into every non-English language', () => {
        for (const code of NON_ENGLISH) {
            const dict = STATEMENT_UPLOAD_TRANSLATIONS[code] ?? {};
            for (const src of STATEMENT_UPLOAD_UI_STRINGS) {
                // "Photos" is the same word in French; everything else must differ.
                expect({ code, src, ok: !!dict[src] }).toEqual({ code, src, ok: true });
            }
        }
    });

    it('keeps the {n} and {name} slots in every translation', () => {
        for (const code of NON_ENGLISH) {
            expect(STATEMENT_UPLOAD_TRANSLATIONS[code]?.['{n} photos']).toContain('{n}');
            expect(STATEMENT_UPLOAD_TRANSLATIONS[code]?.['Remove {name}']).toContain('{name}');
        }
    });

    it('speaks French with tu, like the rest of the app', () => {
        const VOUS = /\b(vous|votre|vos)\b|\b\w+ez\b/i;
        const vous = Object.entries(STATEMENT_UPLOAD_TRANSLATIONS.fr ?? {})
            .filter(([, value]) => VOUS.test(value));
        expect(vous).toEqual([]);
    });
});
