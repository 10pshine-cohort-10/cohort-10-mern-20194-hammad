import { isAllowedLink, normalizeUrl } from './links';
import { sanitizeHtml, sanitizePreviewHtml } from './sanitizeHtml';

describe('sanitizeHtml (DOMPurify)', () => {
  it('keeps the formatting the editor produces', () => {
    const html =
      '<h1>T</h1><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s><br></p>' +
      '<ul><li>a</li></ul><ol><li>b</li></ol><blockquote><p>q</p></blockquote>' +
      '<pre><code>x</code></pre>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it('strips scripts, event handlers, styles and other tags', () => {
    const out = sanitizeHtml(
      '<p onclick="steal()" style="color:red">ok</p><script>alert(1)</script>' +
        '<img src=x onerror="alert(1)"><iframe src="https://evil.test"></iframe><svg onload="x()"></svg>',
    );
    expect(out).toBe('<p>ok</p>');
  });

  it('keeps safe links and forces target and rel', () => {
    expect(sanitizeHtml('<a href="https://a.test" rel="opener" onclick="x()">a</a>')).toBe(
      '<a href="https://a.test" target="_blank" rel="noopener noreferrer">a</a>',
    );
    expect(sanitizeHtml('<a href="mailto:ada@example.com">m</a>')).toContain(
      'href="mailto:ada@example.com"',
    );
  });

  it('removes javascript:, data: and relative link targets', () => {
    for (const href of ['javascript:alert(1)', ' JAVASCRIPT:alert(1)', 'data:text/html,x', '/x']) {
      expect(sanitizeHtml(`<a href="${href}">l</a>`)).toBe(
        '<a target="_blank" rel="noopener noreferrer">l</a>',
      );
    }
  });

  it('sanitizePreviewHtml keeps formatting but turns links into text', () => {
    expect(
      sanitizePreviewHtml(
        '<p>see <a href="https://a.test">this</a> <b>now</b></p><script>x</script>',
      ),
    ).toBe('<p>see this now</p>');
    expect(sanitizePreviewHtml('<h2>T</h2><ul><li><strong>a</strong></li></ul>')).toBe(
      '<h2>T</h2><ul><li><strong>a</strong></li></ul>',
    );
  });
});

describe('links', () => {
  it('isAllowedLink accepts web and email links only', () => {
    expect(isAllowedLink('https://a.test/x?y=1')).toBe(true);
    expect(isAllowedLink(' http://a.test ')).toBe(true);
    expect(isAllowedLink('mailto:ada@example.com')).toBe(true);
    expect(isAllowedLink('javascript:alert(1)')).toBe(false);
    expect(isAllowedLink('ftp://a.test')).toBe(false);
    expect(isAllowedLink('https://')).toBe(false);
    expect(isAllowedLink('https://a b')).toBe(false);
  });

  it('normalizeUrl adds https:// to bare addresses only', () => {
    expect(normalizeUrl(' example.com ')).toBe('https://example.com');
    expect(normalizeUrl('http://a.test')).toBe('http://a.test');
    expect(normalizeUrl('mailto:a@b.test')).toBe('mailto:a@b.test');
    expect(normalizeUrl('javascript:x')).toBe('javascript:x');
    expect(normalizeUrl('  ')).toBe('');
  });
});
