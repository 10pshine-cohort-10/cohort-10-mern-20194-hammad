import { expect } from 'chai';
import { htmlToText } from '../../../src/utils/htmlToText';
import { sanitizeNoteHtml } from '../../../src/utils/sanitize';

describe('sanitizeNoteHtml', () => {
  it('keeps the formatting the editor produces', () => {
    const html =
      '<h1>T</h1><h2>a</h2><h3>b</h3><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s><br></p>' +
      '<ul><li>one</li></ul><ol><li>two</li></ol><blockquote>q</blockquote>' +
      '<pre><code>x = 1</code></pre>';
    expect(sanitizeNoteHtml(html)).to.equal(html.replace('<br>', '<br />'));
  });

  it('removes scripts entirely, including their text', () => {
    expect(sanitizeNoteHtml('<p>hi</p><script>alert(1)</script>')).to.equal('<p>hi</p>');
  });

  it('strips event handlers, styles and disallowed tags', () => {
    const out = sanitizeNoteHtml(
      '<p onclick="x()" style="color:red">a</p><img src=x onerror="alert(1)"><iframe src="//e"></iframe>',
    );
    expect(out).to.equal('<p>a</p>');
    expect(out).to.not.match(/onerror|onclick|style|img|iframe/);
  });

  it('keeps http, https and mailto links and forces a safe target and rel', () => {
    for (const href of ['https://a.test/x', 'http://a.test', 'mailto:ada@example.com']) {
      expect(sanitizeNoteHtml(`<a href="${href}" onclick="x()" rel="opener">l</a>`)).to.equal(
        `<a href="${href}" target="_blank" rel="noopener noreferrer">l</a>`,
      );
    }
  });

  it('drops javascript:, data: and protocol-relative link targets', () => {
    for (const href of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,x',
      '//evil.test',
    ]) {
      expect(sanitizeNoteHtml(`<a href="${href}">l</a>`)).to.equal(
        '<a target="_blank" rel="noopener noreferrer">l</a>',
      );
    }
  });

  it('escapes text that looks like markup', () => {
    expect(sanitizeNoteHtml('a < b & c')).to.equal('a &lt; b &amp; c');
  });
});

describe('htmlToText', () => {
  it('turns block elements and <br> into line breaks', () => {
    expect(htmlToText('<h1>Title</h1><p>one<br />two</p><ul><li>a</li><li>b</li></ul>')).to.equal(
      'Title\none\ntwo\na\nb',
    );
  });

  it('decodes entities and collapses whitespace', () => {
    expect(htmlToText('<p>  a&nbsp;&amp;&nbsp;b &lt;3 &#39;x&#x27; &copy;  </p>')).to.equal(
      "a & b <3 'x' ©",
    );
  });

  it('unescapes only once, so text that reads "&lt;" stays "&lt;"', () => {
    expect(htmlToText('<p>&amp;lt; &quot;q&quot;</p>')).to.equal('&lt; "q"');
  });

  it('gives each editor list item (<li><p>...</p></li>) one line', () => {
    expect(htmlToText('<ul><li><p>a</p></li><li><p>b</p></li></ul><p>c</p>')).to.equal('a\nb\nc');
  });

  it('keeps at most one blank line between paragraphs', () => {
    expect(htmlToText('<p>a</p><p></p><p></p><p>b</p>')).to.equal('a\n\nb');
  });

  it('ignores script and style contents and replaces invalid code points', () => {
    expect(htmlToText('<style>p{}</style><p>a</p><script>x</script>&#99999999;')).to.equal(
      'a\n\ufffd',
    );
  });

  it('returns an empty string for empty markup', () => {
    expect(htmlToText('<p></p><p> </p>')).to.equal('');
  });
});
