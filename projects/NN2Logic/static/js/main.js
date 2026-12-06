// Copy-to-clipboard for the BibTeX block (same behaviour as the DeclareViT page).
(function () {
  var copyBtn = document.getElementById('copy-bibtex');
  if (!copyBtn) return;
  copyBtn.addEventListener('click', function () {
    var code = document.getElementById('bibtex');
    var text = code.textContent;
    function done() {
      copyBtn.textContent = 'Copied';
      setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1500);
    }
    function selectFallback() {
      var range = document.createRange();
      range.selectNodeContents(code);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      try { document.execCommand('copy'); done(); } catch (err) { /* text stays selected for manual copy */ }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, selectFallback);
    } else {
      selectFallback();
    }
  });
})();
