import { asciiPitchText, genrePitchText } from '../project-genre.mjs';

const labelAttributes = ['title', 'aria-label', 'aria-description', 'alt', 'placeholder', 'label'];
const ignored = 'input,textarea,script,style,[contenteditable="true"]';

function setPresentation(source, present, store, node, key, read, write) {
  const prior = store.get(node)?.get(key);
  const following = present(prior?.shown === source ? prior.original : source);
  if (following === source) return;
  const original = prior?.shown === source ? prior.original : source;
  const entries = store.get(node) ?? new Map();
  if (following === original) entries.delete(key);
  else entries.set(key, { original, shown: following });
  store.set(node, entries);
  if (read() === source) write(following);
}

/**
 * Apply the current spelling at the presentation boundary. Detached panels and
 * async preview labels use the same formatter and keep their form values intact.
 */
export function createGenreTextView(document) {
  const original = new WeakMap();
  let genre;
  const present = (node, text) =>
    node.closest('[data-file-name]')
      ? asciiPitchText(text)
      : genrePitchText(text, genre, {
          preserveSharps: Boolean(node.closest('[data-tone-spelling]')),
        });

  function updateAttribute(node, name) {
    if (node.matches(ignored) && name !== 'placeholder' && node.isContentEditable) return;
    const read = () => node.getAttribute(name);
    const format = name === 'placeholder' ? asciiPitchText : (text) => present(node, text);
    if (node.hasAttribute(name))
      setPresentation(read(), format, original, node, name, read, (text) => node.setAttribute(name, text));
  }

  function updateText(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(ignored)) return;
    const read = () => node.nodeValue;
    setPresentation(
      read(),
      (text) => present(parent, text),
      original,
      node,
      'text',
      read,
      (text) => {
        if (parent.matches('option:not([value])')) parent.setAttribute('value', parent.value);
        node.nodeValue = text;
      },
    );
  }

  function updateBranch(root) {
    if (root.nodeType === 3) return updateText(root);
    if (root.nodeType !== 1) return;
    const visit = (node) => {
      if (node.nodeType === 3) updateText(node);
      else for (const name of labelAttributes) updateAttribute(node, name);
    };
    visit(root);
    const walker = document.createTreeWalker(root, 1 | 4);
    for (let node; (node = walker.nextNode()); ) visit(node);
  }

  const observer = new document.defaultView.MutationObserver((changed) => {
    for (const item of changed) {
      if (item.type === 'attributes') updateAttribute(item.target, item.attributeName);
      else if (item.type === 'characterData') updateText(item.target);
      else for (const child of item.addedNodes) updateBranch(child);
    }
  });
  return {
    setGenre(next) {
      if (next === genre) return;
      observer.disconnect();
      genre = next;
      updateBranch(document.body);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: labelAttributes,
      });
    },
  };
}
