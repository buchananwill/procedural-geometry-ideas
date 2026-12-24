import * as shownText from '../../src/components/holed-fixture-text';

/** Journal and spec citations belong in comments. A visitor to a site that embeds the dashboard cannot follow one. */
const INTERNAL_CITATION = /\b[A-Z]{3}\.[DF]?\d+|\bdecisions? \d|\bthis arc\b/;

describe('the text shown for a fixture with holes', () => {
    const sentences = [
        ...Object.values(shownText).filter((value): value is string => typeof value === 'string'),
        ...Object.values(shownText.BLOCKING_DIAGNOSTIC_HEADINGS),
        shownText.holedNoticeText('Holed F1', 1),
    ];

    it.each(sentences)('cites no internal note: %s', (sentence) => {
        expect(sentence).not.toMatch(INTERNAL_CITATION);
    });
});
