var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod2) => function __require() {
  try {
    return mod2 || (0, cb[__getOwnPropNames(cb)[0]])((mod2 = { exports: {} }).exports, mod2), mod2.exports;
  } catch (e) {
    throw mod2 = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod2, isNodeMode, target) => (target = mod2 != null ? __create(__getProtoOf(mod2)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod2 || !mod2.__esModule ? __defProp(target, "default", { value: mod2, enumerable: true }) : target,
  mod2
));
var __toCommonJS = (mod2) => __copyProps(__defProp({}, "__esModule", { value: true }), mod2);

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/util.js
function getAllMatches(string, regex) {
  const matches2 = [];
  let match = regex.exec(string);
  while (match) {
    const allmatches = [];
    allmatches.startIndex = regex.lastIndex - match[0].length;
    const len = match.length;
    for (let index = 0; index < len; index++) {
      allmatches.push(match[index]);
    }
    matches2.push(allmatches);
    match = regex.exec(string);
  }
  return matches2;
}
function isExist(v) {
  return typeof v !== "undefined";
}
var nameStartChar, nameChar, nameRegexp, regexName, isName, DANGEROUS_PROPERTY_NAMES, criticalProperties;
var init_util = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/util.js"() {
    "use strict";
    nameStartChar = ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD";
    nameChar = nameStartChar + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040";
    nameRegexp = "[" + nameStartChar + "][" + nameChar + "]*";
    regexName = new RegExp("^" + nameRegexp + "$");
    isName = function(string) {
      const match = regexName.exec(string);
      return !(match === null || typeof match === "undefined");
    };
    DANGEROUS_PROPERTY_NAMES = [
      // '__proto__',
      // 'constructor',
      // 'prototype',
      "hasOwnProperty",
      "toString",
      "valueOf",
      "__defineGetter__",
      "__defineSetter__",
      "__lookupGetter__",
      "__lookupSetter__"
    ];
    criticalProperties = ["__proto__", "constructor", "prototype"];
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/validator.js
function validate(xmlData, options) {
  options = Object.assign({}, defaultOptions, options);
  const tags = [];
  let tagFound = false;
  let reachedRoot = false;
  if (xmlData[0] === "\uFEFF") {
    xmlData = xmlData.substr(1);
  }
  for (let i = 0; i < xmlData.length; i++) {
    if (xmlData[i] === "<" && xmlData[i + 1] === "?") {
      i += 2;
      i = readPI(xmlData, i);
      if (i.err) return i;
    } else if (xmlData[i] === "<") {
      let tagStartPos = i;
      i++;
      if (xmlData[i] === "!") {
        i = readCommentAndCDATA(xmlData, i);
        continue;
      } else {
        let closingTag = false;
        if (xmlData[i] === "/") {
          closingTag = true;
          i++;
        }
        let tagName = "";
        for (; i < xmlData.length && xmlData[i] !== ">" && xmlData[i] !== " " && xmlData[i] !== "	" && xmlData[i] !== "\n" && xmlData[i] !== "\r"; i++) {
          tagName += xmlData[i];
        }
        tagName = tagName.trim();
        if (tagName[tagName.length - 1] === "/") {
          tagName = tagName.substring(0, tagName.length - 1);
          i--;
        }
        if (!validateTagName(tagName)) {
          let msg;
          if (tagName.trim().length === 0) {
            msg = "Invalid space after '<'.";
          } else {
            msg = "Tag '" + tagName + "' is an invalid name.";
          }
          return getErrorObject("InvalidTag", msg, getLineNumberForPosition(xmlData, i));
        }
        const result = readAttributeStr(xmlData, i);
        if (result === false) {
          return getErrorObject("InvalidAttr", "Attributes for '" + tagName + "' have open quote.", getLineNumberForPosition(xmlData, i));
        }
        let attrStr = result.value;
        i = result.index;
        if (attrStr[attrStr.length - 1] === "/") {
          const attrStrStart = i - attrStr.length;
          attrStr = attrStr.substring(0, attrStr.length - 1);
          const isValid = validateAttributeString(attrStr, options);
          if (isValid === true) {
            tagFound = true;
          } else {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
          }
        } else if (closingTag) {
          if (!result.tagClosed) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
          } else if (attrStr.trim().length > 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
          } else if (tags.length === 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
          } else {
            const otg = tags.pop();
            if (tagName !== otg.tagName) {
              let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
              return getErrorObject(
                "InvalidTag",
                "Expected closing tag '" + otg.tagName + "' (opened in line " + openPos.line + ", col " + openPos.col + ") instead of closing tag '" + tagName + "'.",
                getLineNumberForPosition(xmlData, tagStartPos)
              );
            }
            if (tags.length == 0) {
              reachedRoot = true;
            }
          }
        } else {
          const isValid = validateAttributeString(attrStr, options);
          if (isValid !== true) {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
          }
          if (reachedRoot === true) {
            return getErrorObject("InvalidXml", "Multiple possible root nodes found.", getLineNumberForPosition(xmlData, i));
          } else if (options.unpairedTags.indexOf(tagName) !== -1) {
          } else {
            tags.push({ tagName, tagStartPos });
          }
          tagFound = true;
        }
        for (i++; i < xmlData.length; i++) {
          if (xmlData[i] === "<") {
            if (xmlData[i + 1] === "!") {
              i++;
              i = readCommentAndCDATA(xmlData, i);
              continue;
            } else if (xmlData[i + 1] === "?") {
              i = readPI(xmlData, ++i);
              if (i.err) return i;
            } else {
              break;
            }
          } else if (xmlData[i] === "&") {
            const afterAmp = validateAmpersand(xmlData, i);
            if (afterAmp == -1)
              return getErrorObject("InvalidChar", "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
            i = afterAmp;
          } else {
            if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
              return getErrorObject("InvalidXml", "Extra text at the end", getLineNumberForPosition(xmlData, i));
            }
          }
        }
        if (xmlData[i] === "<") {
          i--;
        }
      }
    } else {
      if (isWhiteSpace(xmlData[i])) {
        continue;
      }
      return getErrorObject("InvalidChar", "char '" + xmlData[i] + "' is not expected.", getLineNumberForPosition(xmlData, i));
    }
  }
  if (!tagFound) {
    return getErrorObject("InvalidXml", "Start tag expected.", 1);
  } else if (tags.length == 1) {
    return getErrorObject("InvalidTag", "Unclosed tag '" + tags[0].tagName + "'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
  } else if (tags.length > 0) {
    return getErrorObject("InvalidXml", "Invalid '" + JSON.stringify(tags.map((t2) => t2.tagName), null, 4).replace(/\r?\n/g, "") + "' found.", { line: 1, col: 1 });
  }
  return true;
}
function isWhiteSpace(char) {
  return char === " " || char === "	" || char === "\n" || char === "\r";
}
function readPI(xmlData, i) {
  const start = i;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] == "?" || xmlData[i] == " ") {
      const tagname = xmlData.substr(start, i - start);
      if (i > 5 && tagname === "xml") {
        return getErrorObject("InvalidXml", "XML declaration allowed only at the start of the document.", getLineNumberForPosition(xmlData, i));
      } else if (xmlData[i] == "?" && xmlData[i + 1] == ">") {
        i++;
        break;
      } else {
        continue;
      }
    }
  }
  return i;
}
function readCommentAndCDATA(xmlData, i) {
  if (xmlData.length > i + 5 && xmlData[i + 1] === "-" && xmlData[i + 2] === "-") {
    for (i += 3; i < xmlData.length; i++) {
      if (xmlData[i] === "-" && xmlData[i + 1] === "-" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  } else if (xmlData.length > i + 8 && xmlData[i + 1] === "D" && xmlData[i + 2] === "O" && xmlData[i + 3] === "C" && xmlData[i + 4] === "T" && xmlData[i + 5] === "Y" && xmlData[i + 6] === "P" && xmlData[i + 7] === "E") {
    let angleBracketsCount = 1;
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "<") {
        angleBracketsCount++;
      } else if (xmlData[i] === ">") {
        angleBracketsCount--;
        if (angleBracketsCount === 0) {
          break;
        }
      }
    }
  } else if (xmlData.length > i + 9 && xmlData[i + 1] === "[" && xmlData[i + 2] === "C" && xmlData[i + 3] === "D" && xmlData[i + 4] === "A" && xmlData[i + 5] === "T" && xmlData[i + 6] === "A" && xmlData[i + 7] === "[") {
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "]" && xmlData[i + 1] === "]" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  }
  return i;
}
function readAttributeStr(xmlData, i) {
  let attrStr = "";
  let startChar = "";
  let tagClosed = false;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
      if (startChar === "") {
        startChar = xmlData[i];
      } else if (startChar !== xmlData[i]) {
      } else {
        startChar = "";
      }
    } else if (xmlData[i] === ">") {
      if (startChar === "") {
        tagClosed = true;
        break;
      }
    }
    attrStr += xmlData[i];
  }
  if (startChar !== "") {
    return false;
  }
  return {
    value: attrStr,
    index: i,
    tagClosed
  };
}
function scanAttributeTokens(attrStr) {
  const tokens = [];
  const len = attrStr.length;
  let i = 0;
  while (i < len) {
    const tokenStart = i;
    while (i < len && isWhiteSpace(attrStr[i])) i++;
    if (i >= len) break;
    if (attrStr[i] === "=") {
      i++;
      continue;
    }
    const leadingWs = attrStr.slice(tokenStart, i);
    const nameStart = i;
    while (i < len && !isWhiteSpace(attrStr[i]) && attrStr[i] !== "=") i++;
    const name = attrStr.slice(nameStart, i);
    let equalsGroup;
    let j = i;
    while (j < len && isWhiteSpace(attrStr[j])) j++;
    if (j < len && attrStr[j] === "=") {
      equalsGroup = attrStr.slice(i, j + 1);
      i = j + 1;
    }
    let quoteChar;
    let value2;
    let k = i;
    while (k < len && isWhiteSpace(attrStr[k])) k++;
    if (k < len && (attrStr[k] === '"' || attrStr[k] === "'")) {
      const valueStart = k + 1;
      const closeIdx = attrStr.indexOf(attrStr[k], valueStart);
      if (closeIdx !== -1) {
        quoteChar = attrStr[k];
        value2 = attrStr.slice(valueStart, closeIdx);
        i = closeIdx + 1;
      }
    }
    const token = { startIndex: tokenStart };
    token[1] = leadingWs;
    token[2] = name;
    token[3] = equalsGroup;
    token[4] = quoteChar !== void 0 ? true : void 0;
    token[5] = quoteChar;
    token[6] = value2;
    tokens.push(token);
  }
  return tokens;
}
function validateAttributeString(attrStr, options) {
  const matches2 = scanAttributeTokens(attrStr);
  const attrNames = {};
  for (let i = 0; i < matches2.length; i++) {
    if (matches2[i][1].length === 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches2[i][2] + "' has no space in starting.", getPositionFromMatch(matches2[i]));
    } else if (matches2[i][3] !== void 0 && matches2[i][4] === void 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches2[i][2] + "' is without value.", getPositionFromMatch(matches2[i]));
    } else if (matches2[i][3] === void 0 && !options.allowBooleanAttributes) {
      return getErrorObject("InvalidAttr", "boolean attribute '" + matches2[i][2] + "' is not allowed.", getPositionFromMatch(matches2[i]));
    }
    const attrName = matches2[i][2];
    if (!validateAttrName(attrName)) {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is an invalid name.", getPositionFromMatch(matches2[i]));
    }
    if (!Object.prototype.hasOwnProperty.call(attrNames, attrName)) {
      attrNames[attrName] = 1;
    } else {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is repeated.", getPositionFromMatch(matches2[i]));
    }
  }
  return true;
}
function validateNumberAmpersand(xmlData, i) {
  let re = /\d/;
  if (xmlData[i] === "x") {
    i++;
    re = /[\da-fA-F]/;
  }
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === ";")
      return i;
    if (!xmlData[i].match(re))
      break;
  }
  return -1;
}
function validateAmpersand(xmlData, i) {
  i++;
  if (xmlData[i] === ";")
    return -1;
  if (xmlData[i] === "#") {
    i++;
    return validateNumberAmpersand(xmlData, i);
  }
  let count2 = 0;
  for (; i < xmlData.length; i++, count2++) {
    if (xmlData[i].match(/\w/) && count2 < 20)
      continue;
    if (xmlData[i] === ";")
      break;
    return -1;
  }
  return i;
}
function getErrorObject(code, message, lineNumber) {
  return {
    err: {
      code,
      msg: message,
      line: lineNumber.line || lineNumber,
      col: lineNumber.col
    }
  };
}
function validateAttrName(attrName) {
  return isName(attrName);
}
function validateTagName(tagname) {
  return isName(tagname);
}
function getLineNumberForPosition(xmlData, index) {
  const lines = xmlData.substring(0, index).split(/\r?\n/);
  return {
    line: lines.length,
    // column number is last line's length + 1, because column numbering starts at 1:
    col: lines[lines.length - 1].length + 1
  };
}
function getPositionFromMatch(match) {
  return match.startIndex + match[1].length;
}
var defaultOptions, doubleQuote, singleQuote;
var init_validator = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/validator.js"() {
    "use strict";
    init_util();
    defaultOptions = {
      allowBooleanAttributes: false,
      //A tag can have attributes without any value
      unpairedTags: []
    };
    doubleQuote = '"';
    singleQuote = "'";
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/entities.js
var CURRENCY, XML, COMMON_HTML;
var init_entities = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/entities.js"() {
    CURRENCY = {
      cent: "\xA2",
      pound: "\xA3",
      curren: "\xA4",
      yen: "\xA5",
      euro: "\u20AC",
      dollar: "$",
      fnof: "\u0192",
      inr: "\u20B9",
      af: "\u060B",
      birr: "\u1265\u122D",
      peso: "\u20B1",
      rub: "\u20BD",
      won: "\u20A9",
      yuan: "\xA5",
      cedil: "\xB8"
    };
    XML = {
      amp: "&",
      apos: "'",
      gt: ">",
      lt: "<",
      quot: '"'
    };
    COMMON_HTML = {
      nbsp: "\xA0",
      copy: "\xA9",
      reg: "\xAE",
      trade: "\u2122",
      mdash: "\u2014",
      ndash: "\u2013",
      hellip: "\u2026",
      laquo: "\xAB",
      raquo: "\xBB",
      lsquo: "\u2018",
      rsquo: "\u2019",
      ldquo: "\u201C",
      rdquo: "\u201D",
      bull: "\u2022",
      para: "\xB6",
      sect: "\xA7",
      deg: "\xB0",
      frac12: "\xBD",
      frac14: "\xBC",
      frac34: "\xBE"
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/EntityDecoder.js
function validateEntityName(name) {
  if (name[0] === "#") {
    throw new Error(`[EntityReplacer] Invalid character '#' in entity name: "${name}"`);
  }
  for (const ch of name) {
    if (SPECIAL_CHARS.has(ch)) {
      throw new Error(`[EntityReplacer] Invalid character '${ch}' in entity name: "${name}"`);
    }
  }
  return name;
}
function mergeEntityMaps(...maps) {
  const out = /* @__PURE__ */ Object.create(null);
  for (const map of maps) {
    if (!map) continue;
    for (const key2 of Object.keys(map)) {
      const raw = map[key2];
      if (typeof raw === "string") {
        out[key2] = raw;
      } else if (raw && typeof raw === "object" && raw.val !== void 0) {
        const val = raw.val;
        if (typeof val === "string") {
          out[key2] = val;
        }
      }
    }
  }
  return out;
}
function parseLimitTiers(raw) {
  if (!raw || raw === LIMIT_TIER_EXTERNAL) return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
  if (raw === LIMIT_TIER_ALL) return /* @__PURE__ */ new Set([LIMIT_TIER_ALL]);
  if (raw === LIMIT_TIER_BASE) return /* @__PURE__ */ new Set([LIMIT_TIER_BASE]);
  if (Array.isArray(raw)) return new Set(raw);
  return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
}
function parseNCRConfig(ncr) {
  if (!ncr) {
    return { xmlVersion: 1, onLevel: NCR_LEVEL.allow, nullLevel: NCR_LEVEL.remove };
  }
  const xmlVersion = ncr.xmlVersion === 1.1 ? 1.1 : 1;
  const onLevel = NCR_LEVEL[ncr.onNCR] ?? NCR_LEVEL.allow;
  const nullLevel = NCR_LEVEL[ncr.nullNCR] ?? NCR_LEVEL.remove;
  const clampedNull = Math.max(nullLevel, NCR_LEVEL.remove);
  return { xmlVersion, onLevel, nullLevel: clampedNull };
}
var ENTITY_ACTION, SPECIAL_CHARS, LIMIT_TIER_EXTERNAL, LIMIT_TIER_BASE, LIMIT_TIER_ALL, NCR_LEVEL, XML10_ALLOWED_C0, EntityDecoder;
var init_EntityDecoder = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/EntityDecoder.js"() {
    init_entities();
    ENTITY_ACTION = Object.freeze({
      /** Resolve and expand the entity normally. */
      ALLOW: "allow",
      /** Silently skip this entity — it will not be registered. */
      BLOCK: "block",
      /** Throw an error, aborting entity registration entirely. */
      THROW: "throw"
    });
    SPECIAL_CHARS = new Set("!?\\\\/[]$%{}^&*()<>|+");
    LIMIT_TIER_EXTERNAL = "external";
    LIMIT_TIER_BASE = "base";
    LIMIT_TIER_ALL = "all";
    NCR_LEVEL = Object.freeze({ allow: 0, leave: 1, remove: 2, throw: 3 });
    XML10_ALLOWED_C0 = /* @__PURE__ */ new Set([9, 10, 13]);
    EntityDecoder = class {
      /**
       * @param {object} [options]
       * @param {object|null}  [options.namedEntities]        — extra named entities merged into base map
       * @param {object}  [options.limit]                 — security limits
       * @param {number}       [options.limit.maxTotalExpansions=0]  — 0 = unlimited
       * @param {number}       [options.limit.maxExpandedLength=0]   — 0 = unlimited
       * @param {'external'|'base'|'all'|string[]} [options.limit.applyLimitsTo='external']
       *   Which entity tiers count against the security limits:
       *   - 'external' (default) — only input/runtime + persistent external entities
       *   - 'base'               — only DEFAULT_XML_ENTITIES + namedEntities
       *   - 'all'                — every entity regardless of tier
       *   - string[]             — explicit combination, e.g. ['external', 'base']
       * @param {((resolved: string, original: string) => string)|null} [options.postCheck=null]
       * @param {string[]} [options.remove=[]] — entity names (e.g. ['nbsp', '#13']) to delete (replace with empty string)
       * @param {string[]} [options.leave=[]]  — entity names to keep as literal (unchanged in output)
       * @param {object}   [options.ncr]       — Numeric Character Reference controls
       * @param {1.0|1.1}  [options.ncr.xmlVersion=1.0]
       *   XML version governing which codepoint ranges are restricted:
       *   - 1.0 — C0 controls U+0001–U+001F (except U+0009/000A/000D) are prohibited
       *   - 1.1 — C0 controls are allowed when written as NCRs; C1 (U+007F–U+009F) decoded as-is
       * @param {'allow'|'leave'|'remove'|'throw'} [options.ncr.onNCR='allow']
       *   Base action for numeric references. Severity order: allow < leave < remove < throw.
       *   For codepoint ranges that carry a minimum level (surrogates → remove, XML 1.0 C0 → remove),
       *   the effective action is max(onNCR, rangeMinimum).
       * @param {'remove'|'throw'} [options.ncr.nullNCR='remove']
       *   Action for U+0000 (null). 'allow' and 'leave' are clamped to 'remove' since null is never safe.
       * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onExternalEntity=null]
       *   Hook called when an external entity is registered via `setExternalEntities()` or
       *   `addExternalEntity()`. Return `ENTITY_ACTION.ALLOW` to accept the entity,
       *   `ENTITY_ACTION.BLOCK` to silently skip it, or `ENTITY_ACTION.THROW` to abort with an error.
       * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onInputEntity=null]
       *   Hook called when an input entity is registered via `addInputEntities()`. Return
       *   `ENTITY_ACTION.ALLOW` to accept, `ENTITY_ACTION.BLOCK` to silently skip, or
       *   `ENTITY_ACTION.THROW` to abort with an error.
       */
      constructor(options = {}) {
        this._limit = options.limit || {};
        this._maxTotalExpansions = this._limit.maxTotalExpansions || 0;
        this._maxExpandedLength = this._limit.maxExpandedLength || 0;
        this._postCheck = typeof options.postCheck === "function" ? options.postCheck : (r) => r;
        this._limitTiers = parseLimitTiers(this._limit.applyLimitsTo ?? LIMIT_TIER_EXTERNAL);
        this._numericAllowed = options.numericAllowed ?? true;
        this._baseMap = mergeEntityMaps(XML, options.namedEntities || null);
        this._externalMap = /* @__PURE__ */ Object.create(null);
        this._inputMap = /* @__PURE__ */ Object.create(null);
        this._totalExpansions = 0;
        this._expandedLength = 0;
        this._removeSet = new Set(options.remove && Array.isArray(options.remove) ? options.remove : []);
        this._leaveSet = new Set(options.leave && Array.isArray(options.leave) ? options.leave : []);
        const ncrCfg = parseNCRConfig(options.ncr);
        this._ncrXmlVersion = ncrCfg.xmlVersion;
        this._ncrOnLevel = ncrCfg.onLevel;
        this._ncrNullLevel = ncrCfg.nullLevel;
        this._onExternalEntity = typeof options.onExternalEntity === "function" ? options.onExternalEntity : null;
        this._onInputEntity = typeof options.onInputEntity === "function" ? options.onInputEntity : null;
      }
      // -------------------------------------------------------------------------
      // Private: registration hook dispatch
      // -------------------------------------------------------------------------
      /**
       * Invoke a registration hook for a single entity name/value pair.
       * Returns true when the entity should be accepted, false when it should be
       * silently skipped (BLOCK), and throws when the hook returns THROW.
       *
       * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} hook
       * @param {string} name
       * @param {string} value
       * @param {string} context  — used in error messages ('external' | 'input')
       * @returns {boolean}  true = accept, false = skip
       */
      _applyRegistrationHook(hook, name, value2, context) {
        if (!hook) return true;
        const action2 = hook(name, value2);
        if (action2 === ENTITY_ACTION.BLOCK) return false;
        if (action2 === ENTITY_ACTION.THROW) {
          throw new Error(
            `[EntityDecoder] Registration of ${context} entity "&${name};" was rejected by hook`
          );
        }
        return true;
      }
      // -------------------------------------------------------------------------
      // Persistent external entity registration
      // -------------------------------------------------------------------------
      /**
       * Replace the full set of persistent external entities.
       * All keys are validated — throws on invalid characters.
       * If `onExternalEntity` is set, it is called once per entry; entries that
       * return `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW`
       * aborts the whole call.
       * @param {Record<string, string | { regex?: RegExp, val: string }>} map
       */
      setExternalEntities(map) {
        if (map) {
          for (const key2 of Object.keys(map)) {
            validateEntityName(key2);
          }
        }
        if (!this._onExternalEntity) {
          this._externalMap = mergeEntityMaps(map);
          return;
        }
        const flat = mergeEntityMaps(map);
        const filtered = /* @__PURE__ */ Object.create(null);
        for (const [name, value2] of Object.entries(flat)) {
          if (this._applyRegistrationHook(this._onExternalEntity, name, value2, "external")) {
            filtered[name] = value2;
          }
        }
        this._externalMap = filtered;
      }
      /**
       * Add a single persistent external entity.
       * If `onExternalEntity` is set it is called before the entity is stored;
       * `ENTITY_ACTION.BLOCK` silently skips storage, `ENTITY_ACTION.THROW` raises.
       * @param {string} key
       * @param {string} value
       */
      addExternalEntity(key2, value2) {
        validateEntityName(key2);
        if (typeof value2 === "string" && value2.indexOf("&") === -1) {
          if (this._applyRegistrationHook(this._onExternalEntity, key2, value2, "external")) {
            this._externalMap[key2] = value2;
          }
        }
      }
      // -------------------------------------------------------------------------
      // Input / runtime entity registration (per document)
      // -------------------------------------------------------------------------
      /**
       * Inject DOCTYPE entities for the current document.
       * Also resets per-document expansion counters.
       * If `onInputEntity` is set it is called once per entry; entries returning
       * `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW` aborts.
       * @param {Record<string, string | { regx?: RegExp, regex?: RegExp, val: string }>} map
       */
      addInputEntities(map) {
        this._totalExpansions = 0;
        this._expandedLength = 0;
        if (!this._onInputEntity) {
          this._inputMap = mergeEntityMaps(map);
          return;
        }
        const flat = mergeEntityMaps(map);
        const filtered = /* @__PURE__ */ Object.create(null);
        for (const [name, value2] of Object.entries(flat)) {
          if (this._applyRegistrationHook(this._onInputEntity, name, value2, "input")) {
            filtered[name] = value2;
          }
        }
        this._inputMap = filtered;
      }
      // -------------------------------------------------------------------------
      // Per-document reset
      // -------------------------------------------------------------------------
      /**
       * Wipe input/runtime entities and reset counters.
       * Call this before processing each new document.
       * @returns {this}
       */
      reset() {
        this._inputMap = /* @__PURE__ */ Object.create(null);
        this._totalExpansions = 0;
        this._expandedLength = 0;
        return this;
      }
      // -------------------------------------------------------------------------
      // XML version (can be set after construction, e.g. once parser reads <?xml?>)
      // -------------------------------------------------------------------------
      /**
       * Update the XML version used for NCR classification.
       * Call this as soon as the document's `<?xml version="...">` declaration is parsed.
       * @param {1.0|1.1|number} version
       */
      setXmlVersion(version) {
        this._ncrXmlVersion = version === 1.1 ? 1.1 : 1;
      }
      // -------------------------------------------------------------------------
      // Primary API
      // -------------------------------------------------------------------------
      /**
       * Replace all entity references in `str` in a single pass.
       *
       * @param {string} str
       * @returns {string}
       */
      decode(str) {
        if (typeof str !== "string" || str.length === 0) return str;
        if (str.indexOf("&") === -1) return str;
        const original = str;
        const chunks = [];
        const len = str.length;
        let last = 0;
        let i = 0;
        const limitExpansions = this._maxTotalExpansions > 0;
        const limitLength = this._maxExpandedLength > 0;
        const checkLimits = limitExpansions || limitLength;
        while (i < len) {
          if (str.charCodeAt(i) !== 38) {
            i++;
            continue;
          }
          let j = i + 1;
          while (j < len && str.charCodeAt(j) !== 59 && j - i <= 32) j++;
          if (j >= len || str.charCodeAt(j) !== 59) {
            i++;
            continue;
          }
          const token = str.slice(i + 1, j);
          if (token.length === 0) {
            i++;
            continue;
          }
          let replacement;
          let tier;
          if (this._removeSet.has(token)) {
            replacement = "";
            if (tier === void 0) {
              tier = LIMIT_TIER_EXTERNAL;
            }
          } else if (this._leaveSet.has(token)) {
            i++;
            continue;
          } else if (token.charCodeAt(0) === 35) {
            const ncrResult = this._resolveNCR(token);
            if (ncrResult === void 0) {
              i++;
              continue;
            }
            replacement = ncrResult;
            tier = LIMIT_TIER_BASE;
          } else {
            const resolved2 = this._resolveName(token);
            replacement = resolved2?.value;
            tier = resolved2?.tier;
          }
          if (replacement === void 0) {
            i++;
            continue;
          }
          if (i > last) chunks.push(str.slice(last, i));
          chunks.push(replacement);
          last = j + 1;
          i = last;
          if (checkLimits && this._tierCounts(tier)) {
            if (limitExpansions) {
              this._totalExpansions++;
              if (this._totalExpansions > this._maxTotalExpansions) {
                throw new Error(
                  `[EntityReplacer] Entity expansion count limit exceeded: ${this._totalExpansions} > ${this._maxTotalExpansions}`
                );
              }
            }
            if (limitLength) {
              const delta = replacement.length - (token.length + 2);
              if (delta > 0) {
                this._expandedLength += delta;
                if (this._expandedLength > this._maxExpandedLength) {
                  throw new Error(
                    `[EntityReplacer] Expanded content length limit exceeded: ${this._expandedLength} > ${this._maxExpandedLength}`
                  );
                }
              }
            }
          }
        }
        if (last < len) chunks.push(str.slice(last));
        const result = chunks.length === 0 ? str : chunks.join("");
        return this._postCheck(result, original);
      }
      // -------------------------------------------------------------------------
      // Private: limit tier check
      // -------------------------------------------------------------------------
      /**
       * Returns true if a resolved entity of the given tier should count
       * against the expansion/length limits.
       * @param {string} tier  — LIMIT_TIER_EXTERNAL | LIMIT_TIER_BASE
       * @returns {boolean}
       */
      _tierCounts(tier) {
        if (this._limitTiers.has(LIMIT_TIER_ALL)) return true;
        return this._limitTiers.has(tier);
      }
      // -------------------------------------------------------------------------
      // Private: entity resolution
      // -------------------------------------------------------------------------
      /**
       * Resolve a named entity token (without & and ;).
       * Priority: inputMap > externalMap > baseMap
       * Returns the resolved value tagged with its limit tier.
       *
       * @param {string} name
       * @returns {{ value: string, tier: string }|undefined}
       */
      _resolveName(name) {
        if (name in this._inputMap) return { value: this._inputMap[name], tier: LIMIT_TIER_EXTERNAL };
        if (name in this._externalMap) return { value: this._externalMap[name], tier: LIMIT_TIER_EXTERNAL };
        if (name in this._baseMap) return { value: this._baseMap[name], tier: LIMIT_TIER_BASE };
        return void 0;
      }
      /**
       * Classify a codepoint and return the minimum action level that must be applied.
       * Returns -1 when no minimum is imposed (normal allow path).
       *
       * Ranges checked (in priority order):
       *   1. U+0000            — null, governed by nullNCR (always ≥ remove)
       *   2. U+D800–U+DFFF     — surrogates, always prohibited (min: remove)
       *   3. U+0001–U+001F \ {0x09,0x0A,0x0D}  — XML 1.0 restricted C0 (min: remove)
       *      (skipped in XML 1.1 — C0 controls are allowed when written as NCRs)
       *
       * @param {number} cp  — codepoint
       * @returns {number}   — minimum NCR_LEVEL value, or -1 for no restriction
       */
      _classifyNCR(cp) {
        if (cp === 0) return this._ncrNullLevel;
        if (cp >= 55296 && cp <= 57343) return NCR_LEVEL.remove;
        if (this._ncrXmlVersion === 1) {
          if (cp >= 1 && cp <= 31 && !XML10_ALLOWED_C0.has(cp)) return NCR_LEVEL.remove;
        }
        return -1;
      }
      /**
       * Execute a resolved NCR action.
       *
       * @param {number} action   — NCR_LEVEL value
       * @param {string} token    — raw token (e.g. '#38') for error messages
       * @param {number} cp       — codepoint, used only for error messages
       * @returns {string|undefined}
       *   - decoded character string  → 'allow'
       *   - ''                        → 'remove'
       *   - undefined                 → 'leave' (caller must skip past '&' only)
       *   - throws Error              → 'throw'
       */
      _applyNCRAction(action2, token, cp) {
        switch (action2) {
          case NCR_LEVEL.allow:
            return String.fromCodePoint(cp);
          case NCR_LEVEL.remove:
            return "";
          case NCR_LEVEL.leave:
            return void 0;
          // signal: keep literal
          case NCR_LEVEL.throw:
            throw new Error(
              `[EntityDecoder] Prohibited numeric character reference &${token}; (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`
            );
          default:
            return String.fromCodePoint(cp);
        }
      }
      /**
       * Full NCR resolution pipeline for a numeric token.
       *
       * Steps:
       *   1. Parse the codepoint (decimal or hex).
       *   2. Validate the raw codepoint range (NaN, <0, >0x10FFFF).
       *   3. If numericAllowed is false and no minimum restriction applies → leave as-is.
       *   4. Classify the codepoint to find the minimum required action level.
       *   5. Resolve effective action = max(onNCR, minimum).
       *   6. Apply and return.
       *
       * @param {string} token  — e.g. '#38', '#x26', '#X26'
       * @returns {string|undefined}
       *   - string (incl. '')  — replacement ('' = remove)
       *   - undefined          — leave original &token; as-is
       */
      _resolveNCR(token) {
        const second = token.charCodeAt(1);
        let cp;
        if (second === 120 || second === 88) {
          cp = parseInt(token.slice(2), 16);
        } else {
          cp = parseInt(token.slice(1), 10);
        }
        if (Number.isNaN(cp) || cp < 0 || cp > 1114111) return void 0;
        const minimum = this._classifyNCR(cp);
        if (!this._numericAllowed && minimum < NCR_LEVEL.remove) return void 0;
        const effective = minimum === -1 ? this._ncrOnLevel : Math.max(this._ncrOnLevel, minimum);
        return this._applyNCRAction(effective, token, cp);
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/index.js
var init_src = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@nodable/entities/src/index.js"() {
    init_EntityDecoder();
    init_entities();
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js
function validatePropertyName(propertyName, optionName) {
  if (typeof propertyName !== "string") {
    return;
  }
  const normalized = propertyName.toLowerCase();
  if (DANGEROUS_PROPERTY_NAMES.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
  if (criticalProperties.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
}
function normalizeProcessEntities(value2, htmlEntities) {
  if (typeof value2 === "boolean") {
    return {
      enabled: value2,
      // true or false
      maxEntitySize: 1e4,
      maxExpansionDepth: 1e4,
      maxTotalExpansions: Infinity,
      maxExpandedLength: 1e5,
      maxEntityCount: 1e3,
      allowedTags: null,
      tagFilter: null,
      appliesTo: "all"
    };
  }
  if (typeof value2 === "object" && value2 !== null) {
    return {
      enabled: value2.enabled !== false,
      maxEntitySize: Math.max(1, value2.maxEntitySize ?? 1e4),
      maxExpansionDepth: Math.max(1, value2.maxExpansionDepth ?? 1e4),
      maxTotalExpansions: Math.max(1, value2.maxTotalExpansions ?? Infinity),
      maxExpandedLength: Math.max(1, value2.maxExpandedLength ?? 1e5),
      maxEntityCount: Math.max(1, value2.maxEntityCount ?? 1e3),
      allowedTags: value2.allowedTags ?? null,
      tagFilter: value2.tagFilter ?? null,
      appliesTo: value2.appliesTo ?? "all"
    };
  }
  return normalizeProcessEntities(true);
}
var defaultOnDangerousProperty, defaultOptions2, buildOptions;
var init_OptionsBuilder = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js"() {
    init_util();
    defaultOnDangerousProperty = (name) => {
      if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
        return "__" + name;
      }
      return name;
    };
    defaultOptions2 = {
      preserveOrder: false,
      attributeNamePrefix: "@_",
      attributesGroupName: false,
      textNodeName: "#text",
      ignoreAttributes: true,
      removeNSPrefix: false,
      // remove NS from tag name or attribute name if true
      allowBooleanAttributes: false,
      //a tag can have attributes without any value
      //ignoreRootElement : false,
      parseTagValue: true,
      parseAttributeValue: false,
      trimValues: true,
      //Trim string values of tag and attributes
      cdataPropName: false,
      numberParseOptions: {
        hex: true,
        leadingZeros: true,
        eNotation: true,
        unicode: false
      },
      tagValueProcessor: function(tagName, val) {
        return val;
      },
      attributeValueProcessor: function(attrName, val) {
        return val;
      },
      stopNodes: [],
      //nested tags will not be parsed even for errors
      alwaysCreateTextNode: false,
      isArray: () => false,
      commentPropName: false,
      unpairedTags: [],
      processEntities: true,
      htmlEntities: false,
      entityDecoder: null,
      ignoreDeclaration: false,
      ignorePiTags: false,
      transformTagName: false,
      transformAttributeName: false,
      updateTag: function(tagName, jPath, attrs2) {
        return tagName;
      },
      // skipEmptyListItem: false
      captureMetaData: false,
      maxNestedTags: 100,
      strictReservedNames: true,
      jPath: true,
      // if true, pass jPath string to callbacks; if false, pass matcher instance
      onDangerousProperty: defaultOnDangerousProperty
    };
    buildOptions = function(options) {
      const built = Object.assign({}, defaultOptions2, options);
      const propertyNameOptions = [
        { value: built.attributeNamePrefix, name: "attributeNamePrefix" },
        { value: built.attributesGroupName, name: "attributesGroupName" },
        { value: built.textNodeName, name: "textNodeName" },
        { value: built.cdataPropName, name: "cdataPropName" },
        { value: built.commentPropName, name: "commentPropName" }
      ];
      for (const { value: value2, name } of propertyNameOptions) {
        if (value2) {
          validatePropertyName(value2, name);
        }
      }
      if (built.onDangerousProperty === null) {
        built.onDangerousProperty = defaultOnDangerousProperty;
      }
      built.processEntities = normalizeProcessEntities(built.processEntities, built.htmlEntities);
      built.unpairedTagsSet = new Set(built.unpairedTags);
      if (built.stopNodes && Array.isArray(built.stopNodes)) {
        built.stopNodes = built.stopNodes.map((node) => {
          if (typeof node === "string" && node.startsWith("*.")) {
            return ".." + node.substring(2);
          }
          return node;
        });
      }
      return built;
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/xmlNode.js
var METADATA_SYMBOL, XmlNode;
var init_xmlNode = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/xmlNode.js"() {
    "use strict";
    if (typeof Symbol !== "function") {
      METADATA_SYMBOL = "@@xmlMetadata";
    } else {
      METADATA_SYMBOL = /* @__PURE__ */ Symbol("XML Node Metadata");
    }
    XmlNode = class {
      constructor(tagname) {
        this.tagname = tagname;
        this.child = [];
        this[":@"] = /* @__PURE__ */ Object.create(null);
      }
      add(key2, val) {
        if (key2 === "__proto__") key2 = "#__proto__";
        this.child.push({ [key2]: val });
      }
      addChild(node, startIndex) {
        if (node.tagname === "__proto__") node.tagname = "#__proto__";
        if (node[":@"] && Object.keys(node[":@"]).length > 0) {
          this.child.push({ [node.tagname]: node.child, [":@"]: node[":@"] });
        } else {
          this.child.push({ [node.tagname]: node.child });
        }
        this.addStartIndex(startIndex);
      }
      addStartIndex(startIndex) {
        if (startIndex !== void 0) {
          this.child[this.child.length - 1][METADATA_SYMBOL] = { startIndex };
        }
      }
      addEndIndex(endIndex) {
        const lastChild = this.child[this.child.length - 1];
        if (lastChild !== void 0 && lastChild[METADATA_SYMBOL] !== void 0 && lastChild[METADATA_SYMBOL].endIndex === void 0) {
          lastChild[METADATA_SYMBOL].endIndex = endIndex;
        }
      }
      /** symbol used for metadata */
      static getMetaDataSymbol() {
        return METADATA_SYMBOL;
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/xml-naming/src/index.js
var nameStartChar10, nameChar10, nameStartChar11, nameChar11, buildRegexes, regexes10, regexes11, nameStartCharAscii, nameCharAscii, regexesAscii, getRegexes, qName, PRODUCTIONS, createValidator;
var init_src2 = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/xml-naming/src/index.js"() {
    nameStartChar10 = ":A-Za-z_\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD";
    nameChar10 = nameStartChar10 + "\\-\\.\\d\xB7\u0300-\u036F\u203F-\u2040";
    nameStartChar11 = ":A-Za-z_\xC0-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
    nameChar11 = nameStartChar11 + "\\-\\.\\d\xB7\u0300-\u036F\u0487\u203F-\u2040";
    buildRegexes = (startChar, char, flags = "") => {
      const ncStart = startChar.replace(":", "");
      const ncChar = char.replace(":", "");
      const ncNamePat = `[${ncStart}][${ncChar}]*`;
      return {
        name: new RegExp(`^[${startChar}][${char}]*$`, flags),
        ncName: new RegExp(`^${ncNamePat}$`, flags),
        qName: new RegExp(`^${ncNamePat}(?::${ncNamePat})?$`, flags),
        nmToken: new RegExp(`^[${char}]+$`, flags),
        nmTokens: new RegExp(`^[${char}]+(?:\\s+[${char}]+)*$`, flags)
      };
    };
    regexes10 = buildRegexes(nameStartChar10, nameChar10);
    regexes11 = buildRegexes(nameStartChar11, nameChar11, "u");
    nameStartCharAscii = ":A-Za-z_";
    nameCharAscii = nameStartCharAscii + "\\-\\.\\d";
    regexesAscii = buildRegexes(nameStartCharAscii, nameCharAscii);
    getRegexes = (xmlVersion = "1.0", asciiOnly = false) => {
      if (asciiOnly) return regexesAscii;
      return xmlVersion === "1.1" ? regexes11 : regexes10;
    };
    qName = (str, { xmlVersion = "1.0", asciiOnly = false } = {}) => getRegexes(xmlVersion, asciiOnly).qName.test(str);
    PRODUCTIONS = ["name", "ncName", "qName", "nmToken", "nmTokens"];
    createValidator = (production, { xmlVersion = "1.0", asciiOnly = false, maxCacheSize = 2048 } = {}) => {
      if (!PRODUCTIONS.includes(production)) {
        throw new TypeError(
          `Unknown production "${production}". Must be one of: ${PRODUCTIONS.join(", ")}`
        );
      }
      const regex = getRegexes(xmlVersion, asciiOnly)[production];
      let cache = /* @__PURE__ */ new Map();
      const validator = (str) => {
        const cached = cache.get(str);
        if (cached !== void 0) return cached;
        const result = regex.test(str);
        if (cache.size < maxCacheSize) cache.set(str, result);
        return result;
      };
      validator.reset = () => {
        cache = /* @__PURE__ */ new Map();
      };
      return validator;
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js
function hasSeq(data, seq, i) {
  for (let j = 0; j < seq.length; j++) {
    if (seq[j] !== data[i + j + 1]) return false;
  }
  return true;
}
function validateEntityName2(name, xmlVersion) {
  if (qName(name, { xmlVersion }))
    return name;
  else
    throw new Error(`Invalid entity name ${name}`);
}
var DocTypeReader, skipWhitespace;
var init_DocTypeReader = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js"() {
    init_src2();
    DocTypeReader = class {
      constructor(options, xmlVersion) {
        this.suppressValidationErr = !options;
        this.options = options;
        this.xmlVersion = xmlVersion || 1;
      }
      setXmlVersion(xmlVersion = 1) {
        this.xmlVersion = xmlVersion;
      }
      readDocType(xmlData, i) {
        const entities = /* @__PURE__ */ Object.create(null);
        let entityCount = 0;
        if (xmlData[i + 3] === "O" && xmlData[i + 4] === "C" && xmlData[i + 5] === "T" && xmlData[i + 6] === "Y" && xmlData[i + 7] === "P" && xmlData[i + 8] === "E") {
          i = i + 9;
          let angleBracketsCount = 1;
          let hasBody = false, comment = false;
          let quoteChar = null;
          let exp = "";
          for (; i < xmlData.length; i++) {
            if (quoteChar !== null) {
              if (xmlData[i] === quoteChar) quoteChar = null;
              exp += xmlData[i];
              continue;
            }
            if (!hasBody && !comment && (xmlData[i] === '"' || xmlData[i] === "'")) {
              quoteChar = xmlData[i];
              exp += xmlData[i];
              continue;
            }
            if (xmlData[i] === "<" && !comment) {
              if (hasBody && hasSeq(xmlData, "!ENTITY", i)) {
                i += 7;
                let entityName, val;
                [entityName, val, i] = this.readEntityExp(xmlData, i + 1, this.suppressValidationErr);
                if (val.indexOf("&") === -1) {
                  if (this.options.enabled !== false && this.options.maxEntityCount != null && entityCount >= this.options.maxEntityCount) {
                    throw new Error(
                      `Entity count (${entityCount + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`
                    );
                  }
                  entities[entityName] = val;
                  entityCount++;
                }
              } else if (hasBody && hasSeq(xmlData, "!ELEMENT", i)) {
                i += 8;
                const { index } = this.readElementExp(xmlData, i + 1);
                i = index;
              } else if (hasBody && hasSeq(xmlData, "!ATTLIST", i)) {
                i += 8;
              } else if (hasBody && hasSeq(xmlData, "!NOTATION", i)) {
                i += 9;
                const { index } = this.readNotationExp(xmlData, i + 1, this.suppressValidationErr);
                i = index;
              } else if (hasSeq(xmlData, "!--", i)) comment = true;
              else throw new Error(`Invalid DOCTYPE`);
              angleBracketsCount++;
              exp = "";
            } else if (xmlData[i] === ">") {
              if (comment) {
                if (xmlData[i - 1] === "-" && xmlData[i - 2] === "-") {
                  comment = false;
                  angleBracketsCount--;
                }
              } else {
                angleBracketsCount--;
              }
              if (angleBracketsCount === 0) {
                break;
              }
            } else if (xmlData[i] === "[") {
              hasBody = true;
            } else {
              exp += xmlData[i];
            }
          }
          if (quoteChar !== null || angleBracketsCount !== 0) {
            throw new Error(`Unclosed DOCTYPE`);
          }
        } else {
          throw new Error(`Invalid Tag instead of DOCTYPE`);
        }
        return { entities, i };
      }
      readEntityExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        const startIndex = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i]) && xmlData[i] !== '"' && xmlData[i] !== "'") {
          i++;
        }
        let entityName = xmlData.substring(startIndex, i);
        validateEntityName2(entityName, { xmlVersion: this.xmlVersion });
        i = skipWhitespace(xmlData, i);
        if (!this.suppressValidationErr) {
          if (xmlData.substring(i, i + 6).toUpperCase() === "SYSTEM") {
            throw new Error("External entities are not supported");
          } else if (xmlData[i] === "%") {
            throw new Error("Parameter entities are not supported");
          }
        }
        let entityValue = "";
        [i, entityValue] = this.readIdentifierVal(xmlData, i, "entity");
        if (this.options.enabled !== false && this.options.maxEntitySize != null && entityValue.length > this.options.maxEntitySize) {
          throw new Error(
            `Entity "${entityName}" size (${entityValue.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`
          );
        }
        i--;
        return [entityName, entityValue, i];
      }
      readNotationExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        const startIndex = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          i++;
        }
        let notationName = xmlData.substring(startIndex, i);
        !this.suppressValidationErr && validateEntityName2(notationName, { xmlVersion: this.xmlVersion });
        i = skipWhitespace(xmlData, i);
        const identifierType = xmlData.substring(i, i + 6).toUpperCase();
        if (!this.suppressValidationErr && identifierType !== "SYSTEM" && identifierType !== "PUBLIC") {
          throw new Error(`Expected SYSTEM or PUBLIC, found "${identifierType}"`);
        }
        i += identifierType.length;
        i = skipWhitespace(xmlData, i);
        let publicIdentifier = null;
        let systemIdentifier = null;
        if (identifierType === "PUBLIC") {
          [i, publicIdentifier] = this.readIdentifierVal(xmlData, i, "publicIdentifier");
          i = skipWhitespace(xmlData, i);
          if (xmlData[i] === '"' || xmlData[i] === "'") {
            [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
          }
        } else if (identifierType === "SYSTEM") {
          [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
          if (!this.suppressValidationErr && !systemIdentifier) {
            throw new Error("Missing mandatory system identifier for SYSTEM notation");
          }
        }
        return { notationName, publicIdentifier, systemIdentifier, index: --i };
      }
      readIdentifierVal(xmlData, i, type) {
        let identifierVal = "";
        const startChar = xmlData[i];
        if (startChar !== '"' && startChar !== "'") {
          throw new Error(`Expected quoted string, found "${startChar}"`);
        }
        i++;
        const startIndex = i;
        while (i < xmlData.length && xmlData[i] !== startChar) {
          i++;
        }
        identifierVal = xmlData.substring(startIndex, i);
        if (xmlData[i] !== startChar) {
          throw new Error(`Unterminated ${type} value`);
        }
        i++;
        return [i, identifierVal];
      }
      readElementExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        const startIndex = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          i++;
        }
        let elementName = xmlData.substring(startIndex, i);
        if (!this.suppressValidationErr && !qName(elementName, { xmlVersion: this.xmlVersion })) {
          throw new Error(`Invalid element name: "${elementName}"`);
        }
        i = skipWhitespace(xmlData, i);
        let contentModel = "";
        if (xmlData[i] === "E" && hasSeq(xmlData, "MPTY", i)) i += 4;
        else if (xmlData[i] === "A" && hasSeq(xmlData, "NY", i)) i += 2;
        else if (xmlData[i] === "(") {
          i++;
          const startIndex2 = i;
          while (i < xmlData.length && xmlData[i] !== ")") {
            i++;
          }
          contentModel = xmlData.substring(startIndex2, i);
          if (xmlData[i] !== ")") {
            throw new Error("Unterminated content model");
          }
        } else if (!this.suppressValidationErr) {
          throw new Error(`Invalid Element Expression, found "${xmlData[i]}"`);
        }
        return {
          elementName,
          contentModel: contentModel.trim(),
          index: i
        };
      }
      readAttlistExp(xmlData, i) {
        i = skipWhitespace(xmlData, i);
        let startIndex = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          i++;
        }
        let elementName = xmlData.substring(startIndex, i);
        validateEntityName2(elementName, { xmlVersion: this.xmlVersion });
        i = skipWhitespace(xmlData, i);
        startIndex = i;
        while (i < xmlData.length && !/\s/.test(xmlData[i])) {
          i++;
        }
        let attributeName = xmlData.substring(startIndex, i);
        if (!validateEntityName2(attributeName, { xmlVersion: this.xmlVersion })) {
          throw new Error(`Invalid attribute name: "${attributeName}"`);
        }
        i = skipWhitespace(xmlData, i);
        let attributeType = "";
        if (xmlData.substring(i, i + 8).toUpperCase() === "NOTATION") {
          attributeType = "NOTATION";
          i += 8;
          i = skipWhitespace(xmlData, i);
          if (xmlData[i] !== "(") {
            throw new Error(`Expected '(', found "${xmlData[i]}"`);
          }
          i++;
          let allowedNotations = [];
          while (i < xmlData.length && xmlData[i] !== ")") {
            const startIndex2 = i;
            while (i < xmlData.length && xmlData[i] !== "|" && xmlData[i] !== ")") {
              i++;
            }
            let notation = xmlData.substring(startIndex2, i);
            notation = notation.trim();
            if (!validateEntityName2(notation, { xmlVersion: this.xmlVersion })) {
              throw new Error(`Invalid notation name: "${notation}"`);
            }
            allowedNotations.push(notation);
            if (xmlData[i] === "|") {
              i++;
              i = skipWhitespace(xmlData, i);
            }
          }
          if (xmlData[i] !== ")") {
            throw new Error("Unterminated list of notations");
          }
          i++;
          attributeType += " (" + allowedNotations.join("|") + ")";
        } else {
          const startIndex2 = i;
          while (i < xmlData.length && !/\s/.test(xmlData[i])) {
            i++;
          }
          attributeType += xmlData.substring(startIndex2, i);
          const validTypes = ["CDATA", "ID", "IDREF", "IDREFS", "ENTITY", "ENTITIES", "NMTOKEN", "NMTOKENS"];
          if (!this.suppressValidationErr && !validTypes.includes(attributeType.toUpperCase())) {
            throw new Error(`Invalid attribute type: "${attributeType}"`);
          }
        }
        i = skipWhitespace(xmlData, i);
        let defaultValue = "";
        if (xmlData.substring(i, i + 8).toUpperCase() === "#REQUIRED") {
          defaultValue = "#REQUIRED";
          i += 8;
        } else if (xmlData.substring(i, i + 7).toUpperCase() === "#IMPLIED") {
          defaultValue = "#IMPLIED";
          i += 7;
        } else {
          [i, defaultValue] = this.readIdentifierVal(xmlData, i, "ATTLIST");
        }
        return {
          elementName,
          attributeName,
          attributeType,
          defaultValue,
          index: i
        };
      }
    };
    skipWhitespace = (data, index) => {
      while (index < data.length && /\s/.test(data[index])) {
        index++;
      }
      return index;
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/anynum/digitTable.js
var SCRIPT_ZEROS, NOT_DIGIT, HIGH_MAP, LOW_MAX, LOW_MIN, TABLE_OFFSET, TABLE_SIZE, TABLE;
var init_digitTable = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/anynum/digitTable.js"() {
    SCRIPT_ZEROS = [
      // Basic Latin (ASCII) — included for completeness / pass-through
      48,
      // 0-9
      // Arabic scripts
      1632,
      // Arabic-Indic ٠١٢٣٤٥٦٧٨٩
      1776,
      // Extended Arabic-Indic (Urdu/Persian/Sindhi) ۰۱۲۳
      // Indic scripts
      2406,
      // Devanagari ०१२३४५६७८९
      2534,
      // Bengali ০১২৩৪৫৬৭৮৯
      2662,
      // Gurmukhi ੦੧੨੩੪੫੬੭੮੯
      2790,
      // Gujarati ૦૧૨૩૪૫૬૭૮૯
      2918,
      // Odia ୦୧୨୩୪୫୬୭୮୯
      3046,
      // Tamil ௦௧௨௩௪௫௬௭௮௯
      3174,
      // Telugu ౦౧౨౩౪౫౬౭౮౯
      3302,
      // Kannada ೦೧೨೩೪೫೬೭೮೯
      3430,
      // Malayalam ൦൧൨൩൪൫൬൭൮൯
      3558,
      // Sinhala Archaic ෦෧෨෩෪෫෬෭෮෯
      // Southeast Asian scripts
      3664,
      // Thai ๐๑๒๓๔๕๖๗๘๙
      3792,
      // Lao ໐໑໒໓໔໕໖໗໘໙
      3872,
      // Tibetan ༠༡༢༣༤༥༦༧༨༩
      4160,
      // Myanmar ၀၁၂၃၄၅၆၇၈၉
      4240,
      // Myanmar Shan ႐႑႒႓႔႕႖႗႘႙
      6112,
      // Khmer ០១២៣៤៥៦៧៨៩
      6160,
      // Mongolian ᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙
      6470,
      // Limbu ᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏
      6608,
      // New Tai Lue ᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙
      6784,
      // Tai Tham Hora ᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉
      6800,
      // Tai Tham Tham ᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙
      6992,
      // Balinese ᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙
      7088,
      // Sundanese ᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹
      7232,
      // Lepcha ᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉
      7248,
      // Ol Chiki ᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙
      // Fullwidth (CJK context)
      65296,
      // Fullwidth ０１２３４５６７８９
      // Mathematical digit variants (Unicode math block)
      120782,
      // Mathematical Bold
      120792,
      // Mathematical Double-Struck
      120802,
      // Mathematical Sans-Serif
      120812,
      // Mathematical Sans-Serif Bold
      120822,
      // Mathematical Monospace
      // Other scripts
      66720,
      // Osmanya 𐒠𐒡𐒢𐒣𐒤𐒥𐒦𐒧𐒨𐒩
      68912,
      // Hanifi Rohingya 𐴰𐴱𐴲𐴳𐴴𐴵𐴶𐴷𐴸𐴹
      69734,
      // Brahmi 𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯
      69872,
      // Sora Sompeng 𑃰𑃱𑃲𑃳𑃴𑃵𑃶𑃷𑃸𑃹
      69942,
      // Chakma 𑄶𑄷𑄸𑄹𑄺𑄻𑄼𑄽𑄾𑄿
      70096,
      // Sharada 𑇐𑇑𑇒𑇓𑇔𑇕𑇖𑇗𑇘𑇙
      70384,
      // Khudawadi 𑋰𑋱𑋲𑋳𑋴𑋵𑋶𑋷𑋸𑋹
      70736,
      // Newa 𑑐𑑑𑑒𑑓𑑔𑑕𑑖𑑗𑑘𑑙
      70864,
      // Tirhuta 𑓐𑓑𑓒𑓓𑓔𑓕𑓖𑓗𑓘𑓙
      71248,
      // Modi 𑙐𑙑𑙒𑙓𑙔𑙕𑙖𑙗𑙘𑙙
      71360,
      // Takri 𑛀𑛁𑛂𑛃𑛄𑛅𑛆𑛇𑛈𑛉
      71472,
      // Ahom 𑜰𑜱𑜲𑜳𑜴𑜵𑜶𑜷𑜸𑜹
      71904,
      // Warang Citi 𑣠𑣡𑣢𑣣𑣤𑣥𑣦𑣧𑣨𑣩
      72016,
      // Dives Akuru 𑥐𑥑𑥒𑥓𑥔𑥕𑥖𑥗𑥘𑥙
      72688,
      // Khitan Small Script 𑯰𑯱𑯲𑯳𑯴𑯵𑯶𑯷𑯸𑯹
      72784,
      // Bhaiksuki 𑱐𑱑𑱒𑱓𑱔𑱕𑱖𑱗𑱘𑱙
      73040,
      // Masaram Gondi 𑵐𑵑𑵒𑵓𑵔𑵕𑵖𑵗𑵘𑵙
      73120,
      // Gunjala Gondi 𑶠𑶡𑶢𑶣𑶤𑶥𑶦𑶧𑶨𑶩
      73552,
      // Kawi 𑽐𑽑𑽒𑽓𑽔𑽕𑽖𑽗𑽘𑽙
      92768,
      // Mro 𖩠𖩡𖩢𖩣𖩤𖩥𖩦𖩧𖩨𖩩
      92864,
      // Tangsa 𖫀𖫁𖫂𖫃𖫄𖫅𖫆𖫇𖫈𖫉
      93008,
      // Pahawh Hmong 𖭐𖭑𖭒𖭓𖭔𖭕𖭖𖭗𖭘𖭙
      123200,
      // Nyiakeng Puachue Hmong 𞅀𞅁𞅂𞅃𞅄𞅅𞅆𞅇𞅈𞅉
      123632,
      // Wancho 𞋰𞋱𞋲𞋳𞋴𞋵𞋶𞋷𞋸𞋹
      124144,
      // Nag Mundari 𞓰𞓱𞓲𞓳𞓴𞓵𞓶𞓷𞓸𞓹
      125264,
      // Adlam 𞥐𞥑𞥒𞥓𞥔𞥕𞥖𞥗𞥘𞥙
      130032
      // Segmented digit symbols 🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹
    ];
    NOT_DIGIT = 255;
    HIGH_MAP = /* @__PURE__ */ new Map();
    LOW_MAX = 65535;
    LOW_MIN = 1632;
    TABLE_OFFSET = LOW_MIN;
    TABLE_SIZE = LOW_MAX - LOW_MIN + 1;
    TABLE = new Uint8Array(TABLE_SIZE).fill(NOT_DIGIT);
    for (const zero of SCRIPT_ZEROS) {
      for (let d = 0; d < 10; d++) {
        const cp = zero + d;
        if (cp <= LOW_MAX) {
          TABLE[cp - TABLE_OFFSET] = d;
        } else {
          HIGH_MAP.set(cp, d);
        }
      }
    }
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/anynum/anynum.js
function anynum(str) {
  if (typeof str !== "string") return str;
  const len = str.length;
  if (len === 0) return str;
  let firstHit = -1;
  for (let i = 0; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) continue;
    if (cc < TABLE_OFFSET) {
      if (MINUS_SET.has(cc)) {
        firstHit = i;
        break;
      }
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          if (HIGH_MAP.has(cp)) {
            firstHit = i;
            break;
          }
        }
      }
      continue;
    }
    if (TABLE[cc - TABLE_OFFSET] !== NOT_DIGIT || MINUS_SET.has(cc)) {
      firstHit = i;
      break;
    }
  }
  if (firstHit === -1) return str;
  const chars = [];
  if (firstHit > 0) chars.push(str.slice(0, firstHit));
  for (let i = firstHit; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) {
      chars.push(str[i]);
      continue;
    }
    if (cc < TABLE_OFFSET) {
      chars.push(MINUS_SET.has(cc) ? "-" : str[i]);
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          const d2 = HIGH_MAP.get(cp);
          if (d2 !== void 0) {
            chars.push(String.fromCharCode(d2 + 48));
            i++;
            continue;
          }
        }
      }
      chars.push(str[i]);
      continue;
    }
    if (MINUS_SET.has(cc)) {
      chars.push("-");
      continue;
    }
    const d = TABLE[cc - TABLE_OFFSET];
    chars.push(d !== NOT_DIGIT ? String.fromCharCode(d + 48) : str[i]);
  }
  return chars.join("");
}
var CHAR_0, CHAR_9, CHAR_MINUS, MINUS_SET, anynum_default;
var init_anynum = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/anynum/anynum.js"() {
    "use strict";
    init_digitTable();
    CHAR_0 = 48;
    CHAR_9 = 57;
    CHAR_MINUS = 45;
    MINUS_SET = /* @__PURE__ */ new Set([8722, 65293, 65123]);
    anynum_default = anynum;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/strnum/strnum.js
function toNumber(str, options = {}) {
  options = Object.assign({}, consider, options);
  if (!str || typeof str !== "string") return str;
  let trimmedStr = str.trim();
  if (trimmedStr.length === 0) return str;
  else if (options.skipLike !== void 0 && options.skipLike.test(trimmedStr)) return str;
  else if (trimmedStr === "0") return 0;
  if (options.unicode) {
    trimmedStr = anynum_default(trimmedStr);
    if (trimmedStr === "0") return 0;
  }
  if (options.hex && hexRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 16);
  } else if (options.binary && binRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 2);
  } else if (options.octal && octRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 8);
  } else if (!isFinite(trimmedStr)) {
    const num = Number(trimmedStr);
    if (Number.isNaN(num)) return str;
    return handleInfinity(str, num, options);
  } else if (trimmedStr.includes("e") || trimmedStr.includes("E")) {
    return resolveEnotation(str, trimmedStr, options);
  } else {
    const match = numRegex.exec(trimmedStr);
    if (match) {
      const sign = match[1] || "";
      const leadingZeros = match[2];
      let numTrimmedByZeros = trimZeros(match[3]);
      const decimalAdjacentToLeadingZeros = sign ? (
        // 0., -00., 000.
        trimmedStr[leadingZeros.length + 1] === "."
      ) : trimmedStr[leadingZeros.length] === ".";
      if (!options.leadingZeros && (leadingZeros.length > 1 || leadingZeros.length === 1 && !decimalAdjacentToLeadingZeros)) {
        return str;
      } else {
        const num = Number(trimmedStr);
        const parsedStr = String(num);
        if (num === 0) return num;
        if (parsedStr.search(/[eE]/) !== -1) {
          if (options.eNotation) return num;
          else return str;
        } else if (trimmedStr.indexOf(".") !== -1) {
          if (parsedStr === "0") return num;
          else if (parsedStr === numTrimmedByZeros) return num;
          else if (parsedStr === `${sign}${numTrimmedByZeros}`) return num;
          else return str;
        }
        let n = leadingZeros ? numTrimmedByZeros : trimmedStr;
        if (leadingZeros) {
          return n === parsedStr || sign + n === parsedStr ? num : str;
        } else {
          return n === parsedStr || n === sign + parsedStr ? num : str;
        }
      }
    } else {
      return str;
    }
  }
}
function resolveEnotation(str, trimmedStr, options) {
  if (!options.eNotation) return str;
  const notation = trimmedStr.match(eNotationRegx);
  if (notation) {
    let sign = notation[1] || "";
    const eChar = notation[3].indexOf("e") === -1 ? "E" : "e";
    const leadingZeros = notation[2];
    const eAdjacentToLeadingZeros = sign ? (
      // 0E.
      trimmedStr[leadingZeros.length + 1] === eChar
    ) : trimmedStr[leadingZeros.length] === eChar;
    if (leadingZeros.length > 1 && eAdjacentToLeadingZeros) return str;
    else if (leadingZeros.length === 1 && (notation[3].startsWith(`.${eChar}`) || notation[3][0] === eChar)) {
      return Number(trimmedStr);
    } else if (leadingZeros.length > 0) {
      if (options.leadingZeros && !eAdjacentToLeadingZeros) {
        return Number(trimmedStr);
      } else return str;
    } else {
      return Number(trimmedStr);
    }
  } else {
    return str;
  }
}
function trimZeros(numStr) {
  if (numStr && numStr.indexOf(".") !== -1) {
    let end = numStr.length;
    while (end > 0 && numStr.charCodeAt(end - 1) === 48) end--;
    numStr = numStr.slice(0, end);
    if (numStr === ".") numStr = "0";
    else if (numStr[0] === ".") numStr = "0" + numStr;
    else if (numStr[numStr.length - 1] === ".") numStr = numStr.substring(0, numStr.length - 1);
    return numStr;
  }
  return numStr;
}
function parse_int(numStr, base) {
  const str = numStr.trim();
  if (base === 2 || base === 8) numStr = str.substring(2);
  if (parseInt) return parseInt(numStr, base);
  else if (Number.parseInt) return Number.parseInt(numStr, base);
  else if (window && window.parseInt) return window.parseInt(numStr, base);
  else throw new Error("parseInt, Number.parseInt, window.parseInt are not supported");
}
function handleInfinity(str, num, options) {
  const isPositive = num === Infinity;
  switch (options.infinity.toLowerCase()) {
    case "null":
      return null;
    case "infinity":
      return num;
    // Return Infinity or -Infinity
    case "string":
      return isPositive ? "Infinity" : "-Infinity";
    case "original":
    default:
      return str;
  }
}
var hexRegex, binRegex, octRegex, numRegex, consider, eNotationRegx;
var init_strnum = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/strnum/strnum.js"() {
    init_anynum();
    hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
    binRegex = /^0b[01]+$/;
    octRegex = /^0o[0-7]+$/;
    numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
    consider = {
      hex: true,
      binary: false,
      octal: false,
      leadingZeros: true,
      decimalPoint: ".",
      eNotation: true,
      //skipLike: /regex/,
      infinity: "original",
      // "null", "infinity" (Infinity type), "string" ("Infinity" (the string literal))
      unicode: false
    };
    eNotationRegx = /^([-+])?(0*)(\d*(\.\d*)?[eE][-\+]?\d+)$/;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/ignoreAttributes.js
function getIgnoreAttributesFn(ignoreAttributes) {
  if (typeof ignoreAttributes === "function") {
    return ignoreAttributes;
  }
  if (Array.isArray(ignoreAttributes)) {
    return (attrName) => {
      for (const pattern of ignoreAttributes) {
        if (typeof pattern === "string" && attrName === pattern) {
          return true;
        }
        if (pattern instanceof RegExp && pattern.test(attrName)) {
          return true;
        }
      }
    };
  }
  return () => false;
}
var init_ignoreAttributes = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/ignoreAttributes.js"() {
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/Expression.js
var Expression;
var init_Expression = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/Expression.js"() {
    Expression = class {
      /**
       * Create a new Expression
       * @param {string} pattern - Pattern string (e.g., "root.users.user", "..user[id]")
       * @param {Object} options - Configuration options
       * @param {string} options.separator - Path separator (default: '.')
       */
      constructor(pattern, options = {}, data) {
        this.pattern = pattern;
        this.separator = options.separator || ".";
        this.segments = this._parse(pattern);
        this.data = data;
        this._hasDeepWildcard = this.segments.some((seg) => seg.type === "deep-wildcard");
        this._hasAttributeCondition = this.segments.some((seg) => seg.attrName !== void 0);
        this._hasPositionSelector = this.segments.some((seg) => seg.position !== void 0);
      }
      /**
       * Parse pattern string into segments
       * @private
       * @param {string} pattern - Pattern to parse
       * @returns {Array} Array of segment objects
       */
      _parse(pattern) {
        const segments = [];
        let i = 0;
        let currentPart = "";
        while (i < pattern.length) {
          if (pattern[i] === this.separator) {
            if (i + 1 < pattern.length && pattern[i + 1] === this.separator) {
              if (currentPart.trim()) {
                segments.push(this._parseSegment(currentPart.trim()));
                currentPart = "";
              }
              segments.push({ type: "deep-wildcard" });
              i += 2;
            } else {
              if (currentPart.trim()) {
                segments.push(this._parseSegment(currentPart.trim()));
              }
              currentPart = "";
              i++;
            }
          } else {
            currentPart += pattern[i];
            i++;
          }
        }
        if (currentPart.trim()) {
          segments.push(this._parseSegment(currentPart.trim()));
        }
        return segments;
      }
      /**
       * Parse a single segment
       * @private
       * @param {string} part - Segment string (e.g., "user", "ns::user", "user[id]", "ns::user:first")
       * @returns {Object} Segment object
       */
      _parseSegment(part) {
        const segment = { type: "tag" };
        let bracketContent = null;
        let withoutBrackets = part;
        const bracketMatch = part.match(/^([^\[]+)(\[[^\]]*\])(.*)$/);
        if (bracketMatch) {
          withoutBrackets = bracketMatch[1] + bracketMatch[3];
          if (bracketMatch[2]) {
            const content = bracketMatch[2].slice(1, -1);
            if (content) {
              bracketContent = content;
            }
          }
        }
        let namespace = void 0;
        let tagAndPosition = withoutBrackets;
        if (withoutBrackets.includes("::")) {
          const nsIndex = withoutBrackets.indexOf("::");
          namespace = withoutBrackets.substring(0, nsIndex).trim();
          tagAndPosition = withoutBrackets.substring(nsIndex + 2).trim();
          if (!namespace) {
            throw new Error(`Invalid namespace in pattern: ${part}`);
          }
        }
        let tag = void 0;
        let positionMatch = null;
        if (tagAndPosition.includes(":")) {
          const colonIndex = tagAndPosition.lastIndexOf(":");
          const tagPart = tagAndPosition.substring(0, colonIndex).trim();
          const posPart = tagAndPosition.substring(colonIndex + 1).trim();
          const isPositionKeyword = ["first", "last", "odd", "even"].includes(posPart) || /^nth\(\d+\)$/.test(posPart);
          if (isPositionKeyword) {
            tag = tagPart;
            positionMatch = posPart;
          } else {
            tag = tagAndPosition;
          }
        } else {
          tag = tagAndPosition;
        }
        if (!tag) {
          throw new Error(`Invalid segment pattern: ${part}`);
        }
        segment.tag = tag;
        if (namespace) {
          segment.namespace = namespace;
        }
        if (bracketContent) {
          if (bracketContent.includes("=")) {
            const eqIndex = bracketContent.indexOf("=");
            segment.attrName = bracketContent.substring(0, eqIndex).trim();
            segment.attrValue = bracketContent.substring(eqIndex + 1).trim();
          } else {
            segment.attrName = bracketContent.trim();
          }
        }
        if (positionMatch) {
          const nthMatch = positionMatch.match(/^nth\((\d+)\)$/);
          if (nthMatch) {
            segment.position = "nth";
            segment.positionValue = parseInt(nthMatch[1], 10);
          } else {
            segment.position = positionMatch;
          }
        }
        return segment;
      }
      /**
       * Get the number of segments
       * @returns {number}
       */
      get length() {
        return this.segments.length;
      }
      /**
       * Check if expression contains deep wildcard
       * @returns {boolean}
       */
      hasDeepWildcard() {
        return this._hasDeepWildcard;
      }
      /**
       * Check if expression has attribute conditions
       * @returns {boolean}
       */
      hasAttributeCondition() {
        return this._hasAttributeCondition;
      }
      /**
       * Check if expression has position selectors
       * @returns {boolean}
       */
      hasPositionSelector() {
        return this._hasPositionSelector;
      }
      /**
       * Get string representation
       * @returns {string}
       */
      toString() {
        return this.pattern;
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/ExpressionSet.js
var ExpressionSet;
var init_ExpressionSet = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/ExpressionSet.js"() {
    ExpressionSet = class {
      constructor() {
        this._byDepthAndTag = /* @__PURE__ */ new Map();
        this._wildcardByDepth = /* @__PURE__ */ new Map();
        this._deepWildcards = [];
        this._deepByTerminalTag = /* @__PURE__ */ new Map();
        this._patterns = /* @__PURE__ */ new Set();
        this._sealed = false;
      }
      /**
       * Add an Expression to the set.
       * Duplicate patterns (same pattern string) are silently ignored.
       *
       * @param {import('./Expression.js').default} expression - A pre-constructed Expression instance
       * @returns {this} for chaining
       * @throws {TypeError} if called after seal()
       *
       * @example
       * set.add(new Expression('root.users.user'));
       * set.add(new Expression('..script'));
       */
      add(expression2) {
        if (this._sealed) {
          throw new TypeError(
            "ExpressionSet is sealed. Create a new ExpressionSet to add more expressions."
          );
        }
        if (this._patterns.has(expression2.pattern)) return this;
        this._patterns.add(expression2.pattern);
        if (expression2.hasDeepWildcard()) {
          const lastSeg2 = expression2.segments[expression2.segments.length - 1];
          if (lastSeg2 && lastSeg2.type !== "deep-wildcard" && lastSeg2.tag !== "*") {
            const tag2 = lastSeg2.tag;
            if (!this._deepByTerminalTag.has(tag2)) this._deepByTerminalTag.set(tag2, []);
            this._deepByTerminalTag.get(tag2).push(expression2);
          } else {
            this._deepWildcards.push(expression2);
          }
          return this;
        }
        const depth = expression2.length;
        const lastSeg = expression2.segments[expression2.segments.length - 1];
        const tag = lastSeg?.tag;
        if (!tag || tag === "*") {
          if (!this._wildcardByDepth.has(depth)) this._wildcardByDepth.set(depth, []);
          this._wildcardByDepth.get(depth).push(expression2);
        } else {
          const key2 = `${depth}:${tag}`;
          if (!this._byDepthAndTag.has(key2)) this._byDepthAndTag.set(key2, []);
          this._byDepthAndTag.get(key2).push(expression2);
        }
        return this;
      }
      /**
       * Add multiple expressions at once.
       *
       * @param {import('./Expression.js').default[]} expressions - Array of Expression instances
       * @returns {this} for chaining
       *
       * @example
       * set.addAll([
       *   new Expression('root.users.user'),
       *   new Expression('root.config.setting'),
       * ]);
       */
      addAll(expressions) {
        for (const expr of expressions) this.add(expr);
        return this;
      }
      /**
       * Check whether a pattern string is already present in the set.
       *
       * @param {import('./Expression.js').default} expression
       * @returns {boolean}
       */
      has(expression2) {
        return this._patterns.has(expression2.pattern);
      }
      /**
       * Number of expressions in the set.
       * @type {number}
       */
      get size() {
        return this._patterns.size;
      }
      /**
       * Seal the set against further modifications.
       * Useful to prevent accidental mutations after config is built.
       * Calling add() or addAll() on a sealed set throws a TypeError.
       *
       * @returns {this}
       */
      seal() {
        this._sealed = true;
        return this;
      }
      /**
       * Whether the set has been sealed.
       * @type {boolean}
       */
      get isSealed() {
        return this._sealed;
      }
      /**
       * Test whether the matcher's current path matches any expression in the set.
       *
       * Evaluation order (cheapest → most expensive):
       *  1. Exact depth + tag bucket  — O(1) lookup, typically 0–2 expressions
       *  2. Depth-only wildcard bucket — O(1) lookup, rare
       *  3. Deep-wildcard list         — always checked, but usually small
       *
       * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
       * @returns {boolean} true if any expression matches the current path
       *
       * @example
       * if (stopNodes.matchesAny(matcher)) {
       *   // handle stop node
       * }
       */
      matchesAny(matcher) {
        return this.findMatch(matcher) !== null;
      }
      /**
      * Find and return the first Expression that matches the matcher's current path.
      *
      * Uses the same evaluation order as matchesAny (cheapest → most expensive):
      *  1. Exact depth + tag bucket
      *  2. Depth-only wildcard bucket
      *  3. Deep-wildcard list
      *
      * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
      * @returns {import('./Expression.js').default | null} the first matching Expression, or null
      *
      * @example
      * const expr = stopNodes.findMatch(matcher);
      * if (expr) {
      *   // access expr.config, expr.pattern, etc.
      * }
      */
      findMatch(matcher) {
        const depth = matcher.getDepth();
        const tag = matcher.getCurrentTag();
        const exactKey = `${depth}:${tag}`;
        const exactBucket = this._byDepthAndTag.get(exactKey);
        if (exactBucket) {
          for (let i = 0; i < exactBucket.length; i++) {
            if (matcher.matches(exactBucket[i])) return exactBucket[i];
          }
        }
        const wildcardBucket = this._wildcardByDepth.get(depth);
        if (wildcardBucket) {
          for (let i = 0; i < wildcardBucket.length; i++) {
            if (matcher.matches(wildcardBucket[i])) return wildcardBucket[i];
          }
        }
        const deepBucket = this._deepByTerminalTag.get(tag);
        if (deepBucket) {
          for (let i = 0; i < deepBucket.length; i++) {
            if (matcher.matches(deepBucket[i])) return deepBucket[i];
          }
        }
        for (let i = 0; i < this._deepWildcards.length; i++) {
          if (matcher.matches(this._deepWildcards[i])) return this._deepWildcards[i];
        }
        return null;
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/Matcher.js
var MatcherView, Matcher;
var init_Matcher = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/Matcher.js"() {
    MatcherView = class {
      /**
       * @param {Matcher} matcher - The parent Matcher instance to read from.
       */
      constructor(matcher) {
        this._matcher = matcher;
      }
      /**
       * Get the path separator used by the parent matcher.
       * @returns {string}
       */
      get separator() {
        return this._matcher.separator;
      }
      /**
       * Get current tag name.
       * @returns {string|undefined}
       */
      getCurrentTag() {
        const path = this._matcher.path;
        return path.length > 0 ? path[path.length - 1].tag : void 0;
      }
      /**
       * Get current namespace.
       * @returns {string|undefined}
       */
      getCurrentNamespace() {
        const path = this._matcher.path;
        return path.length > 0 ? path[path.length - 1].namespace : void 0;
      }
      /**
       * Get current node's attribute value.
       * @param {string} attrName
       * @returns {*}
       */
      getAttrValue(attrName) {
        const path = this._matcher.path;
        if (path.length === 0) return void 0;
        return path[path.length - 1].values?.[attrName];
      }
      /**
       * Check if current node has an attribute.
       * @param {string} attrName
       * @returns {boolean}
       */
      hasAttr(attrName) {
        const path = this._matcher.path;
        if (path.length === 0) return false;
        const current = path[path.length - 1];
        return current.values !== void 0 && attrName in current.values;
      }
      /**
       * Get the value of a "kept" attribute from the nearest ancestor (or
       * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
       * @param {string} attrName
       * @returns {*}
       */
      getAnyParentAttr(attrName) {
        return this._matcher.getAnyParentAttr(attrName);
      }
      /**
       * Check whether any ancestor (or the current node) kept the given
       * attribute via `push(tag, attrs, ns, { keep: [...] })`.
       * @param {string} attrName
       * @returns {boolean}
       */
      hasAnyParentAttr(attrName) {
        return this._matcher.hasAnyParentAttr(attrName);
      }
      /**
       * Get current node's sibling position (child index in parent).
       * @returns {number}
       */
      getPosition() {
        const path = this._matcher.path;
        if (path.length === 0) return -1;
        return path[path.length - 1].position ?? 0;
      }
      /**
       * Get current node's repeat counter (occurrence count of this tag name).
       * @returns {number}
       */
      getCounter() {
        const path = this._matcher.path;
        if (path.length === 0) return -1;
        return path[path.length - 1].counter ?? 0;
      }
      /**
       * Get current node's sibling index (alias for getPosition).
       * @returns {number}
       * @deprecated Use getPosition() or getCounter() instead
       */
      getIndex() {
        return this.getPosition();
      }
      /**
       * Get current path depth.
       * @returns {number}
       */
      getDepth() {
        return this._matcher.path.length;
      }
      /**
       * Get path as string.
       * @param {string} [separator] - Optional separator (uses default if not provided)
       * @param {boolean} [includeNamespace=true]
       * @returns {string}
       */
      toString(separator, includeNamespace = true) {
        return this._matcher.toString(separator, includeNamespace);
      }
      /**
       * Get path as array of tag names.
       * @returns {string[]}
       */
      toArray() {
        return this._matcher.path.map((n) => n.tag);
      }
      /**
       * Match current path against an Expression.
       * @param {Expression} expression
       * @returns {boolean}
       */
      matches(expression2) {
        return this._matcher.matches(expression2);
      }
      /**
       * Match any expression in the given set against the current path.
       * @param {ExpressionSet} exprSet
       * @returns {boolean}
       */
      matchesAny(exprSet) {
        return exprSet.matchesAny(this._matcher);
      }
    };
    Matcher = class {
      /**
       * Create a new Matcher.
       * @param {Object} [options={}]
       * @param {string} [options.separator='.'] - Default path separator
       */
      constructor(options = {}) {
        this.separator = options.separator || ".";
        this.path = [];
        this.siblingStacks = [];
        this._pathStringCache = null;
        this._view = new MatcherView(this);
        this._keptAttrs = [];
      }
      /**
       * Push a new tag onto the path.
       * @param {string} tagName
       * @param {Object|null} [attrValues=null]
       * @param {string|null} [namespace=null]
       * @param {Object|null} [options=null]
       * @param {string[]} [options.keep] - Names of attributes (from attrValues)
       */
      push(tagName, attrValues = null, namespace = null, options = null) {
        this._pathStringCache = null;
        if (this.path.length > 0) {
          this.path[this.path.length - 1].values = void 0;
        }
        const currentLevel = this.path.length;
        let level = this.siblingStacks[currentLevel];
        if (!level) {
          level = { counts: /* @__PURE__ */ new Map(), total: 0 };
          this.siblingStacks[currentLevel] = level;
        }
        const siblingKey = namespace ? `${namespace}:${tagName}` : tagName;
        const counter = level.counts.get(siblingKey) || 0;
        const position = level.total;
        level.counts.set(siblingKey, counter + 1);
        level.total++;
        const node = {
          tag: tagName,
          position,
          counter
        };
        if (namespace !== null && namespace !== void 0) {
          node.namespace = namespace;
        }
        if (attrValues !== null && attrValues !== void 0) {
          node.values = attrValues;
        }
        this.path.push(node);
        const depth = this.path.length;
        const keep = options !== null ? options.keep : null;
        if (keep !== null && keep !== void 0 && keep.length > 0 && attrValues) {
          for (let i = 0; i < keep.length; i++) {
            const name = keep[i];
            if (attrValues[name] !== void 0) {
              this._keptAttrs.push({ depth, name, value: attrValues[name] });
            }
          }
        }
      }
      /**
       * Pop the last tag from the path.
       * @returns {Object|undefined} The popped node
       */
      pop() {
        if (this.path.length === 0) return void 0;
        this._pathStringCache = null;
        const node = this.path.pop();
        if (this.siblingStacks.length > this.path.length + 1) {
          this.siblingStacks.length = this.path.length + 1;
        }
        const poppedDepth = this.path.length + 1;
        while (this._keptAttrs.length > 0 && this._keptAttrs[this._keptAttrs.length - 1].depth >= poppedDepth) {
          this._keptAttrs.pop();
        }
        return node;
      }
      /**
       * Update current node's attribute values.
       * Useful when attributes are parsed after push.
       * @param {Object} attrValues
       */
      updateCurrent(attrValues) {
        if (this.path.length > 0) {
          const current = this.path[this.path.length - 1];
          if (attrValues !== null && attrValues !== void 0) {
            current.values = attrValues;
          }
        }
      }
      /**
       * Get current tag name.
       * @returns {string|undefined}
       */
      getCurrentTag() {
        return this.path.length > 0 ? this.path[this.path.length - 1].tag : void 0;
      }
      /**
       * Get current namespace.
       * @returns {string|undefined}
       */
      getCurrentNamespace() {
        return this.path.length > 0 ? this.path[this.path.length - 1].namespace : void 0;
      }
      /**
       * Get current node's attribute value.
       * @param {string} attrName
       * @returns {*}
       */
      getAttrValue(attrName) {
        if (this.path.length === 0) return void 0;
        return this.path[this.path.length - 1].values?.[attrName];
      }
      /**
       * Check if current node has an attribute.
       * @param {string} attrName
       * @returns {boolean}
       */
      hasAttr(attrName) {
        if (this.path.length === 0) return false;
        const current = this.path[this.path.length - 1];
        return current.values !== void 0 && attrName in current.values;
      }
      /**
       * Get the value of a "kept" attribute from the nearest ancestor (or
       * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
       * Unlike getAttrValue(), this works regardless of how deep the path has
       * gone since the attribute was pushed — but only for attribute names that
       * were explicitly marked with `keep` at push time. Cost is proportional to
       * the number of currently-kept attributes (typically 0-3), not path depth.
       * @param {string} attrName
       * @returns {*} the value, or undefined if no ancestor kept this attribute
       */
      getAnyParentAttr(attrName) {
        const kept = this._keptAttrs;
        for (let i = kept.length - 1; i >= 0; i--) {
          if (kept[i].name === attrName) return kept[i].value;
        }
        return void 0;
      }
      /**
       * Check whether any ancestor (or the current node) kept the given
       * attribute via `push(tag, attrs, ns, { keep: [...] })`.
       * @param {string} attrName
       * @returns {boolean}
       */
      hasAnyParentAttr(attrName) {
        const kept = this._keptAttrs;
        for (let i = kept.length - 1; i >= 0; i--) {
          if (kept[i].name === attrName) return true;
        }
        return false;
      }
      /**
       * Get current node's sibling position (child index in parent).
       * @returns {number}
       */
      getPosition() {
        if (this.path.length === 0) return -1;
        return this.path[this.path.length - 1].position ?? 0;
      }
      /**
       * Get current node's repeat counter (occurrence count of this tag name).
       * @returns {number}
       */
      getCounter() {
        if (this.path.length === 0) return -1;
        return this.path[this.path.length - 1].counter ?? 0;
      }
      /**
       * Get current node's sibling index (alias for getPosition).
       * @returns {number}
       * @deprecated Use getPosition() or getCounter() instead
       */
      getIndex() {
        return this.getPosition();
      }
      /**
       * Get current path depth.
       * @returns {number}
       */
      getDepth() {
        return this.path.length;
      }
      /**
       * Get path as string.
       * @param {string} [separator] - Optional separator (uses default if not provided)
       * @param {boolean} [includeNamespace=true]
       * @returns {string}
       */
      toString(separator, includeNamespace = true) {
        const sep2 = separator || this.separator;
        const isDefault = sep2 === this.separator && includeNamespace === true;
        if (isDefault) {
          if (this._pathStringCache !== null) {
            return this._pathStringCache;
          }
          const result = this.path.map(
            (n) => n.namespace ? `${n.namespace}:${n.tag}` : n.tag
          ).join(sep2);
          this._pathStringCache = result;
          return result;
        }
        return this.path.map(
          (n) => includeNamespace && n.namespace ? `${n.namespace}:${n.tag}` : n.tag
        ).join(sep2);
      }
      /**
       * Get path as array of tag names.
       * @returns {string[]}
       */
      toArray() {
        return this.path.map((n) => n.tag);
      }
      /**
       * Reset the path to empty.
       */
      reset() {
        this._pathStringCache = null;
        this.path = [];
        this.siblingStacks = [];
        this._keptAttrs = [];
      }
      /**
       * Match current path against an Expression.
       * @param {Expression} expression
       * @returns {boolean}
       */
      matches(expression2) {
        const segments = expression2.segments;
        if (segments.length === 0) {
          return false;
        }
        if (expression2.hasDeepWildcard()) {
          return this._matchWithDeepWildcard(segments);
        }
        return this._matchSimple(segments);
      }
      /**
       * @private
       */
      _matchSimple(segments) {
        if (this.path.length !== segments.length) {
          return false;
        }
        for (let i = 0; i < segments.length; i++) {
          if (!this._matchSegment(segments[i], this.path[i], i === this.path.length - 1)) {
            return false;
          }
        }
        return true;
      }
      /**
       * @private
       */
      _matchWithDeepWildcard(segments) {
        let pathIdx = this.path.length - 1;
        let segIdx = segments.length - 1;
        while (segIdx >= 0 && pathIdx >= 0) {
          const segment = segments[segIdx];
          if (segment.type === "deep-wildcard") {
            segIdx--;
            if (segIdx < 0) {
              return true;
            }
            const nextSeg = segments[segIdx];
            let found = false;
            for (let i = pathIdx; i >= 0; i--) {
              if (this._matchSegment(nextSeg, this.path[i], i === this.path.length - 1)) {
                pathIdx = i - 1;
                segIdx--;
                found = true;
                break;
              }
            }
            if (!found) {
              return false;
            }
          } else {
            if (!this._matchSegment(segment, this.path[pathIdx], pathIdx === this.path.length - 1)) {
              return false;
            }
            pathIdx--;
            segIdx--;
          }
        }
        return segIdx < 0;
      }
      /**
       * @private
       */
      _matchSegment(segment, node, isCurrentNode) {
        if (segment.tag !== "*" && segment.tag !== node.tag) {
          return false;
        }
        if (segment.namespace !== void 0) {
          if (segment.namespace !== "*" && segment.namespace !== node.namespace) {
            return false;
          }
        }
        if (segment.attrName !== void 0) {
          if (!isCurrentNode) {
            return false;
          }
          if (!node.values || !(segment.attrName in node.values)) {
            return false;
          }
          if (segment.attrValue !== void 0) {
            if (String(node.values[segment.attrName]) !== String(segment.attrValue)) {
              return false;
            }
          }
        }
        if (segment.position !== void 0) {
          if (!isCurrentNode) {
            return false;
          }
          const counter = node.counter ?? 0;
          if (segment.position === "first" && counter !== 0) {
            return false;
          } else if (segment.position === "odd" && counter % 2 !== 1) {
            return false;
          } else if (segment.position === "even" && counter % 2 !== 0) {
            return false;
          } else if (segment.position === "nth" && counter !== segment.positionValue) {
            return false;
          }
        }
        return true;
      }
      /**
       * Match any expression in the given set against the current path.
       * @param {ExpressionSet} exprSet
       * @returns {boolean}
       */
      matchesAny(exprSet) {
        return exprSet.matchesAny(this);
      }
      /**
       * Create a snapshot of current state.
       * @returns {Object}
       */
      snapshot() {
        return {
          path: this.path.map((node) => ({ ...node })),
          siblingStacks: this.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level),
          keptAttrs: this._keptAttrs.map((entry) => ({ ...entry }))
        };
      }
      /**
       * Restore state from snapshot.
       * @param {Object} snapshot
       */
      restore(snapshot) {
        this._pathStringCache = null;
        this.path = snapshot.path.map((node) => ({ ...node }));
        this.siblingStacks = snapshot.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level);
        this._keptAttrs = (snapshot.keptAttrs || []).map((entry) => ({ ...entry }));
      }
      /**
       * Return the read-only {@link MatcherView} for this matcher.
       *
       * The same instance is returned on every call — no allocation occurs.
       * It always reflects the current parser state and is safe to pass to
       * user callbacks without risk of accidental mutation.
       *
       * @returns {MatcherView}
       *
       * @example
       * const view = matcher.readOnly();
       * // pass view to callbacks — it stays in sync automatically
       * view.matches(expr);       // ✓
       * view.getCurrentTag();     // ✓
       * // view.push(...)         // ✗ method does not exist — caught by TypeScript
       */
      readOnly() {
        return this._view;
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/index.js
var init_src3 = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/path-expression-matcher/src/index.js"() {
    init_Expression();
    init_Matcher();
    init_ExpressionSet();
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/html.js
var HTML_PATTERNS, html_default;
var init_html = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/html.js"() {
    HTML_PATTERNS = [
      {
        id: "html-script-open",
        description: "<script opening tag",
        pattern: /<script[\s>/]/i
      },
      {
        id: "html-script-close",
        description: "</script closing tag",
        pattern: /<\/script[\s>]/i
      },
      {
        id: "html-javascript-protocol",
        description: "javascript: URI scheme (with optional whitespace/encoding)",
        // Handles j&#x61;vascript:, j\u0061vascript:, and whitespace variants
        pattern: /j[\t\n\r ]*a[\t\n\r ]*v[\t\n\r ]*a[\t\n\r ]*s[\t\n\r ]*c[\t\n\r ]*r[\t\n\r ]*i[\t\n\r ]*p[\t\n\r ]*t[\t\n\r ]*:/i
      },
      {
        id: "html-vbscript-protocol",
        description: "vbscript: URI scheme",
        pattern: /vbscript[\t\n\r ]*:/i
      },
      {
        id: "html-data-html",
        description: "data:text/html URI \u2014 can execute scripts in browsers",
        pattern: /data[\t\n\r ]*:[\t\n\r ]*text\/html/i
      },
      {
        id: "html-data-xhtml",
        description: "data:application/xhtml+xml URI",
        pattern: /data[\t\n\r ]*:[\t\n\r ]*application\/xhtml/i
      },
      {
        id: "html-data-svg",
        description: "data:image/svg+xml URI \u2014 can execute scripts",
        pattern: /data[\t\n\r ]*:[\t\n\r ]*image\/svg\+xml/i
      },
      {
        id: "html-inline-event-handler",
        description: "Inline event handler attributes: onclick=, onerror=, onload=, etc.",
        // \bon ensures we match a word boundary so "phonetic=" is not caught
        pattern: /\bon\w{1,30}\s*=/i
      },
      {
        id: "html-entity-obfuscated-script",
        description: "HTML-entity-encoded <script (e.g. &#x3C;script or &lt;script)",
        // Entities include optional trailing semicolon: &#x3C; or &#x3C (both valid in HTML5)
        pattern: /(?:&#x0*3[Cc];?|&#0*60;?|&lt;)\s*script/i
      },
      {
        id: "html-entity-obfuscated-javascript",
        description: 'HTML-entity-encoded javascript: (partial \u2014 catches common &#106; or &#x6a; for "j")',
        pattern: /(?:&#x0*6[Aa];?|&#0*106;?)\s*(?:&#x0*61;?|a)[\s\S]{0,80}script\s*:/i
      },
      {
        id: "html-style-expression",
        description: "CSS expression() \u2014 IE-era code execution in style attributes",
        pattern: /style[\s\S]{0,20}expression\s*\(/i
      },
      {
        id: "html-object-embed",
        description: "<object or <embed tags that can load active content",
        pattern: /<(?:object|embed)[\s>/]/i
      },
      {
        id: "html-base-tag",
        description: "<base href= \u2014 can hijack all relative URLs on a page",
        pattern: /<base[\s>]/i
      },
      {
        id: "html-meta-refresh",
        description: '<meta http-equiv="refresh" \u2014 can redirect users',
        pattern: /<meta[\s\S]{0,40}http-equiv[\s\S]{0,20}refresh/i
      },
      {
        id: "html-srcdoc",
        description: "srcdoc= attribute on iframes \u2014 embeds HTML that can run scripts",
        pattern: /srcdoc\s*=/i
      },
      {
        id: "html-iframe",
        description: "<iframe tag",
        pattern: /<iframe[\s>/]/i
      },
      {
        id: "html-form",
        description: "<form tag \u2014 can be used for phishing / credential harvesting injection",
        pattern: /<form[\s>/]/i
      }
    ];
    html_default = HTML_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/xml.js
var XML_PATTERNS, xml_default;
var init_xml = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/xml.js"() {
    XML_PATTERNS = [
      {
        id: "xml-cdata-injection",
        description: "CDATA section injection: <![CDATA[ breaks out of text node context",
        pattern: /<!\[CDATA\[/i
      },
      {
        id: "xml-cdata-close",
        description: "CDATA close sequence: ]]> can terminate an enclosing CDATA section",
        pattern: /\]\]>/
      },
      {
        id: "xml-processing-instruction",
        description: "XML processing instruction: <?xml-stylesheet or <?php etc.",
        pattern: /<\?(?:xml[\- ]|php|asp)/i
      },
      {
        id: "xml-doctype-injection",
        description: "DOCTYPE declaration embedded in content \u2014 can define entities",
        // Match <!DOCTYPE followed by end-of-string, whitespace, or [ (internal subset)
        pattern: /<!DOCTYPE(?:[\s[]|$)/i
      },
      {
        id: "xml-entity-system",
        description: "SYSTEM keyword \u2014 used in external entity declarations (XXE)",
        pattern: /\bSYSTEM\s+["']/i
      },
      {
        id: "xml-entity-public",
        description: "PUBLIC keyword \u2014 used in external entity declarations (XXE)",
        pattern: /\bPUBLIC\s+["']/i
      },
      {
        id: "xml-entity-declaration",
        description: "<!ENTITY declaration \u2014 defines entities, potential XXE or entity expansion",
        pattern: /<!ENTITY[\s%]/i
      },
      {
        id: "xml-billion-laughs",
        description: "Entity reference chaining / billion laughs: repeated &eX; style references",
        // Heuristic: 3+ consecutive entity refs suggests expansion attack
        pattern: /(?:&\w{1,20};){3,}/
      },
      {
        id: "xml-namespace-confusion",
        description: "xmlns: attribute injection \u2014 can redefine namespaces to confuse parsers",
        // pattern: /\bxmlns\s*(?::\w{1,40})?\s*=/i,
        pattern: /\bxmlns(?::\w{1,40})?\s*=/i
      },
      {
        id: "xml-comment-injection",
        description: "<!-- comment injection \u2014 can hide content from some parsers",
        pattern: /<!--/
      },
      {
        id: "xml-comment-close",
        description: "--> closes an enclosing XML comment",
        pattern: /-->/
      },
      {
        id: "xml-pi-close",
        description: "?> closes an enclosing processing instruction",
        pattern: /\?>/
      }
    ];
    xml_default = XML_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/svg.js
var SVG_PATTERNS, svg_default;
var init_svg = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/svg.js"() {
    SVG_PATTERNS = [
      {
        id: "svg-script-element",
        description: "<script element inside SVG executes JavaScript",
        pattern: /<script[\s>/]/i
      },
      {
        id: "svg-xlink-href-javascript",
        description: "xlink:href with javascript: \u2014 classic SVG XSS via <a> or <use>",
        pattern: /xlink\s*:\s*href\s*=\s*["']?\s*javascript\s*:/i
      },
      {
        id: "svg-href-javascript",
        description: "href= with javascript: in SVG context (<a>, <animate>, etc.)",
        pattern: /href\s*=\s*["']?\s*javascript\s*:/i
      },
      {
        id: "svg-foreignobject",
        description: "<foreignObject embeds HTML inside SVG \u2014 can execute scripts",
        pattern: /<foreignObject[\s>/]/i
      },
      {
        id: "svg-use-external",
        description: "<use xlink:href or href pointing to external resource (non-fragment URL)",
        // Match <use with href= where the value starts with a non-# character (external URL)
        // [\"'][^#] catches quoted values not starting with #; [^\"'#\s>] catches unquoted
        pattern: /<use[\s\S]{0,60}(?:xlink\s*:\s*)?href\s*=\s*(?:["'][^#]|[^"'#\s>])/i
      },
      {
        id: "svg-animate-href",
        description: '<animate attributeName="href" \u2014 can dynamically change href to javascript:',
        pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*href["']/i
      },
      {
        id: "svg-animate-xlinkhref",
        description: '<animate attributeName="xlink:href"',
        pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*xlink\s*:\s*href["']/i
      },
      {
        id: "svg-set-javascript",
        description: '<set to="javascript:..." \u2014 sets an attribute to a javascript: URI',
        pattern: /<set[\s\S]{0,80}to\s*=\s*["']?\s*javascript\s*:/i
      },
      {
        id: "svg-event-handler",
        description: "SVG-specific event handler attributes: onload=, onerror=, onactivate=, etc.",
        pattern: /\bon(?:load|error|activate|begin|end|repeat|focus|blur|click|mouse\w{1,20}|key\w{1,20})\s*=/i
      },
      {
        id: "svg-handler-generic",
        description: "Generic on* handler catch-all for SVG attributes",
        pattern: /\bon\w{1,30}\s*=/i
      },
      {
        id: "svg-filter-feimage",
        description: "<feImage href= \u2014 filter primitive that can load external resources",
        pattern: /<feImage[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=/i
      },
      {
        id: "svg-image-external",
        description: "<image xlink:href with http/https or javascript protocol",
        pattern: /<image[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=\s*["']?\s*(?:https?|javascript)\s*:/i
      },
      {
        id: "svg-style-javascript",
        description: "style= attribute containing javascript: (e.g. background:url(javascript:...))",
        pattern: /style\s*=[\s\S]{0,60}javascript\s*:/i
      }
    ];
    svg_default = SVG_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/sql.js
var SQL_PATTERNS, sql_default;
var init_sql = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/sql.js"() {
    SQL_PATTERNS = [
      {
        id: "sql-block-comment-open",
        description: "SQL block comment open: /* ... */ \u2014 unusual in legitimate user text",
        pattern: /\/\*/
      },
      {
        id: "sql-union-select",
        description: "UNION SELECT \u2014 most common SQL injection aggregation attack",
        pattern: /\bUNION\s{1,20}(?:ALL\s{1,20})?SELECT\b/i
      },
      {
        id: "sql-drop-table",
        description: "DROP TABLE \u2014 destructive DDL injection",
        pattern: /\bDROP\s{1,20}TABLE\b/i
      },
      {
        id: "sql-drop-database",
        description: "DROP DATABASE \u2014 destructive DDL injection",
        pattern: /\bDROP\s{1,20}DATABASE\b/i
      },
      {
        id: "sql-insert-into",
        description: "INSERT INTO \u2014 data injection",
        pattern: /\bINSERT\s{1,20}INTO\b/i
      },
      {
        id: "sql-delete-from",
        description: "DELETE FROM \u2014 data deletion injection",
        pattern: /\bDELETE\s{1,20}FROM\b/i
      },
      {
        id: "sql-update-set",
        description: "UPDATE ... SET \u2014 data modification injection",
        // Allows arbitrary content between UPDATE and SET (table name, alias, etc.)
        pattern: /\bUPDATE\b[\s\S]{1,60}\bSET\b/i
      },
      {
        id: "sql-exec-xp",
        description: "EXEC xp_ \u2014 MSSQL extended stored procedure execution",
        pattern: /\bEXEC(?:UTE)?\s{1,20}xp_/i
      },
      {
        id: "sql-tautology-string",
        description: `Classic string tautology: ' OR '1'='1 or " OR "1"="1"`,
        // Last quote is optional — injection may truncate it: ' OR '1'='1--
        pattern: /'\s{0,10}OR\s{0,10}'[^']{0,20}'\s*=\s*'[^']{0,20}/i
      },
      {
        id: "sql-tautology-numeric",
        description: "Numeric tautology: OR 1=1",
        pattern: /\bOR\s{1,10}1\s*=\s*1\b/i
      },
      {
        id: "sql-always-true-zero",
        description: "Numeric tautology: OR 0=0",
        pattern: /\bOR\s{1,10}0\s*=\s*0\b/i
      },
      {
        id: "sql-sleep-benchmark",
        description: "Time-based blind injection: SLEEP() or BENCHMARK()",
        pattern: /\b(?:SLEEP|BENCHMARK)\s*\(/i
      },
      {
        id: "sql-waitfor-delay",
        description: "MSSQL time-based blind injection: WAITFOR DELAY",
        pattern: /\bWAITFOR\s{1,20}DELAY\b/i
      },
      {
        id: "sql-char-function",
        description: "CHAR() function \u2014 used to obfuscate injected strings",
        pattern: /\bCHAR\s*\(\s*\d{1,3}/i
      },
      {
        id: "sql-information-schema",
        description: "INFORMATION_SCHEMA \u2014 reconnaissance query for table/column enumeration",
        pattern: /\bINFORMATION_SCHEMA\b/i
      }
    ];
    sql_default = SQL_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/shell.js
var SHELL_PATTERNS, shell_default;
var init_shell = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/shell.js"() {
    SHELL_PATTERNS = [
      {
        id: "shell-path-traversal-unix",
        description: "Unix path traversal: ../  \u2014 climbing the directory tree",
        pattern: /\.\.\//
      },
      {
        id: "shell-path-traversal-windows",
        description: "Windows path traversal: ..\\ \u2014 climbing the directory tree",
        pattern: /\.\.\\/
      },
      {
        id: "shell-path-traversal-encoded",
        description: "URL-encoded path traversal: %2e%2e or %2f variants",
        pattern: /%2e%2e|%2f\.\.|\.\.%2f/i
      },
      {
        id: "shell-null-byte",
        description: "Null byte injection: \\x00 or %00 \u2014 truncates strings in C-backed functions",
        pattern: /\x00|%00/
      },
      {
        id: "shell-semicolon",
        description: "Semicolon command separator: cmd1; cmd2",
        pattern: /;/
      },
      {
        id: "shell-pipe",
        description: "Pipe operator: cmd1 | cmd2",
        pattern: /\|/
      },
      {
        id: "shell-and-operator",
        description: "AND operator: cmd1 && cmd2",
        pattern: /&&/
      },
      {
        id: "shell-or-operator",
        description: "OR operator: cmd1 || cmd2",
        pattern: /\|\|/
      },
      {
        id: "shell-backtick",
        description: "Backtick command substitution: `cmd`",
        pattern: /`/
      },
      {
        id: "shell-dollar-paren",
        description: "Dollar-paren command substitution: $(cmd)",
        pattern: /\$\(/
      },
      {
        id: "shell-dollar-brace",
        description: "Dollar-brace variable expansion: ${var} \u2014 can be abused for injection",
        pattern: /\$\{/
      },
      {
        id: "shell-redirect-out",
        description: "Output redirection: cmd > file or cmd >> file",
        pattern: />{1,2}/
      },
      {
        id: "shell-redirect-in",
        description: "Input redirection: cmd < file",
        pattern: /</
      },
      {
        id: "shell-newline-injection",
        description: "Newline injection: \\n or \\r \u2014 can inject new shell commands",
        pattern: /[\n\r]/
      },
      {
        id: "shell-glob-star",
        description: "Glob expansion: * or ? \u2014 can expand to unintended files",
        // Only flag when combined with path separators to reduce false positives
        pattern: /[/\\][*?]/
      },
      {
        id: "shell-absolute-root",
        description: "Absolute root path injection: string starting with / or \\ (Windows UNC)",
        pattern: /^(?:\/|\\\\)/
      },
      {
        id: "shell-windows-drive",
        description: "Windows drive letter path injection: C:\\ or D:/",
        pattern: /^[a-zA-Z]:[/\\]/
      },
      {
        id: "shell-curl-wget",
        description: "curl/wget with URL or flags \u2014 can exfiltrate data or download payloads",
        // Require a URL scheme (http/https/ftp) or a flag (-) to reduce false positives
        // "curl is a tool" won't match; "curl http://..." or "curl -s ..." will
        pattern: /\b(?:curl|wget)\s+(?:https?:\/\/|ftp:\/\/|-)/i
      }
    ];
    shell_default = SHELL_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/redos.js
var REDOS_PATTERNS, redos_default;
var init_redos = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/redos.js"() {
    REDOS_PATTERNS = [
      {
        id: "redos-nested-quantifier-plus",
        description: "Nested + quantifier inside a group with outer quantifier: (a+)+, (.+b)*, etc.",
        // Matches any group containing a + quantifier, with an outer * or + — catches (a+)+, (.+b)*, etc.
        pattern: /\([^)]*\+[^)]*\)[+*]/
      },
      {
        id: "redos-nested-quantifier-star",
        description: "Nested * quantifier: (a*)* or (a*)+ \u2014 catastrophic backtracking",
        pattern: /\([^)]*\*[^)]*\)[*+]/
      },
      {
        id: "redos-nested-groups",
        description: "Doubly nested quantified groups: ((a+)+) \u2014 guaranteed catastrophic",
        pattern: /\(\([^)]{0,40}\)[+*]\)[+*]/
      },
      {
        id: "redos-alternation-overlap",
        description: "Overlapping alternation under quantifier: (a|a)+ \u2014 ambiguous NFA paths",
        // Detect repeated identical alternatives under a quantifier
        pattern: /\(([^|()]{1,20})\|(?:\1)(?:\|[^|()]{1,20}){0,5}\)[+*?]{1,2}/
      },
      {
        id: "redos-star-plus-concat",
        description: "(x*x)+ pattern \u2014 triggers super-linear backtracking",
        pattern: /\([^)]{0,10}\*[^)]{0,10}\)[+*]/
      },
      {
        id: "redos-dot-star-greedy",
        description: "(.*){n,} or (.+){n,} \u2014 repeated greedy dot quantifiers",
        pattern: /\(\.[*+]\)\{?\d/
      },
      {
        id: "redos-large-repetition",
        description: "Very large fixed or range repetition count {1000,} or {1000,n} \u2014 denial of service via backtracking",
        // Matches { followed by 4+ digits (≥1000), then optional ,digits }
        pattern: /\{\d{4,}(?:,\d*)?\}/
      },
      {
        id: "redos-catastrophic-alternation",
        description: "Long alternation with many similar branches \u2014 polynomial backtracking risk",
        // Heuristic: 10+ pipe-separated alternatives in a single group
        pattern: /\([^)]{0,200}(?:\|[^|)]{0,50}){9,}\)/
      }
    ];
    redos_default = REDOS_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/nosql.js
var sep, NOSQL_PATTERNS, nosql_default;
var init_nosql = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/nosql.js"() {
    sep = `["'\\s]*:`;
    NOSQL_PATTERNS = [
      // ─── MongoDB $ operator injection ────────────────────────────────────────
      {
        id: "nosql-where-operator",
        description: "$where \u2014 executes arbitrary JavaScript server-side in MongoDB",
        pattern: new RegExp(`\\$where${sep}`, "i")
      },
      {
        id: "nosql-ne-operator",
        description: '$ne \u2014 "not equal" operator used to bypass equality checks',
        pattern: new RegExp(`\\$ne${sep}`, "i")
      },
      {
        id: "nosql-gt-operator",
        description: '$gt \u2014 "greater than" used to bypass password/value checks',
        pattern: new RegExp(`\\$gte?${sep}`, "i")
      },
      {
        id: "nosql-lt-operator",
        description: '$lt / $lte \u2014 "less than" bypass variants',
        pattern: new RegExp(`\\$lte?${sep}`, "i")
      },
      {
        id: "nosql-regex-operator",
        description: "$regex \u2014 can be used to extract data character by character (blind injection)",
        pattern: new RegExp(`\\$regex${sep}`, "i")
      },
      {
        id: "nosql-or-operator",
        description: "$or \u2014 logical OR; used to create always-true conditions",
        pattern: new RegExp(`\\$or${sep}\\s*\\[`, "i")
      },
      {
        id: "nosql-and-operator",
        description: "$and \u2014 logical AND operator injection",
        pattern: new RegExp(`\\$and${sep}\\s*\\[`, "i")
      },
      {
        id: "nosql-nor-operator",
        description: "$nor \u2014 logical NOR operator injection",
        pattern: new RegExp(`\\$nor${sep}\\s*\\[`, "i")
      },
      {
        id: "nosql-exists-operator",
        description: "$exists \u2014 can enumerate fields to determine schema",
        pattern: new RegExp(`\\$exists${sep}`, "i")
      },
      {
        id: "nosql-in-operator",
        description: "$in \u2014 matches any value in a list; can enumerate values",
        pattern: new RegExp(`\\$in${sep}\\s*\\[`, "i")
      },
      {
        id: "nosql-expr-operator",
        description: "$expr \u2014 allows aggregation expressions in queries (MongoDB 3.6+)",
        pattern: new RegExp(`\\$expr${sep}`, "i")
      },
      {
        id: "nosql-function-operator",
        description: "$function \u2014 executes arbitrary JavaScript in MongoDB 4.4+",
        pattern: new RegExp(`\\$function${sep}`, "i")
      },
      {
        id: "nosql-accumulator-operator",
        description: "$accumulator \u2014 custom aggregation with arbitrary JS execution",
        pattern: new RegExp(`\\$accumulator${sep}`, "i")
      },
      // ─── Prototype pollution ─────────────────────────────────────────────────
      {
        id: "nosql-proto-pollution",
        description: "__proto__ \u2014 prototype pollution via object key injection",
        pattern: /__proto__/
      },
      {
        id: "nosql-constructor-prototype",
        description: "constructor.prototype \u2014 alternative prototype pollution vector (dot notation or JSON key)",
        // Matches dot-notation (obj.constructor.prototype) and JSON key adjacency
        // ("constructor": {"prototype": ...})
        pattern: /constructor[\s"':.,{\[]*prototype/i
      },
      {
        id: "nosql-proto-bracket",
        description: '["__proto__"] \u2014 bracket-notation prototype pollution',
        pattern: /\[["']__proto__["']\]/
      }
    ];
    nosql_default = NOSQL_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/log.js
var LOG_PATTERNS, log_default;
var init_log = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/log.js"() {
    LOG_PATTERNS = [
      // ─── CRLF / newline injection ─────────────────────────────────────────────
      {
        id: "log-crlf-injection",
        description: "CRLF injection: literal \\r or \\n embeds fake log lines",
        pattern: /[\r\n]/
      },
      {
        id: "log-url-encoded-crlf",
        description: "URL-encoded CRLF: %0d, %0a, %0D, %0A \u2014 decoded by some log parsers",
        pattern: /%0[dDaA]/
      },
      {
        id: "log-unicode-newline",
        description: "Unicode newline variants: U+2028 (line separator), U+2029 (paragraph separator)",
        pattern: /[\u2028\u2029]/
      },
      // ─── Log4Shell / JNDI injection (CVE-2021-44228) ─────────────────────────
      {
        id: "log-log4shell-jndi",
        description: "Log4Shell: ${jndi:...} triggers remote code execution in Apache Log4j",
        pattern: /\$\{jndi\s*:/i
      },
      {
        id: "log-log4shell-obfuscated",
        description: "Obfuscated Log4Shell: ${::-j}... lookup-bypass prefix used to evade WAF detection",
        // ${::- is the Log4j lookup-bypass escape sequence; presence alone is suspicious
        pattern: /\$\{::-/
      },
      {
        id: "log-log4j-lookup",
        description: "Log4j lookup syntax: ${env:...}, ${sys:...}, ${ctx:...} \u2014 data exfiltration",
        pattern: /\$\{(?:env|sys|ctx|main|map|sd|web|docker|k8s|spring)\s*:/i
      },
      // ─── Server-Side Template Injection (SSTI) in log messages ───────────────
      {
        id: "log-ssti-double-brace",
        description: "SSTI double-brace: {{expression}} \u2014 Jinja2, Twig, Handlebars, etc.",
        pattern: /\{\{[\s\S]{0,80}\}\}/
      },
      {
        id: "log-ssti-hash-brace",
        description: "SSTI hash-brace: #{expression} \u2014 Thymeleaf, Velocity, Ruby ERB",
        pattern: /#\{[\s\S]{0,80}\}/
      },
      {
        id: "log-ssti-dollar-brace",
        description: "SSTI/EL injection: ${expression with operators or method calls} \u2014 JSP EL, Freemarker, SpEL",
        // Require that the ${...} content looks like an expression, not a plain variable name.
        // Flags if the content contains: . ( * + operators, or known SSTI keywords.
        // This avoids flagging ${PATH}, ${HOME} etc. (plain shell variables).
        pattern: /\$\{[^}]*(?:\.|\(|\*|\+|\bclass\b|\bruntime\b|\bprocess\b|\bexec\b)[^}]{0,80}\}/i
      },
      {
        id: "log-ssti-percent-tag",
        description: "SSTI ERB/ASP tag: <%= expression %> \u2014 Ruby ERB, ASP",
        pattern: /<%=[\s\S]{0,80}%>/
      },
      // ─── Null byte ────────────────────────────────────────────────────────────
      {
        id: "log-null-byte",
        description: "Null byte: \\x00 or %00 \u2014 can truncate log entries in C-backed loggers",
        pattern: /\x00|%00/
      },
      // ─── ANSI escape injection ────────────────────────────────────────────────
      {
        id: "log-ansi-escape",
        description: "ANSI escape sequence: ESC[ \u2014 can manipulate terminal output when logs are tailed",
        pattern: /\x1b\[/
      }
    ];
    log_default = LOG_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/sql-strict.js
var SQL_STRICT_EXTRA, SQL_STRICT_PATTERNS, sql_strict_default;
var init_sql_strict = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/contexts/sql-strict.js"() {
    init_sql();
    SQL_STRICT_EXTRA = [
      {
        id: "sql-line-comment",
        description: "SQL line comment: -- followed by whitespace or end of string",
        pattern: /--(?:\s|$)/
      },
      {
        id: "sql-stacked-query",
        description: "Stacked queries: semicolon immediately followed by a SQL keyword",
        pattern: /;\s{0,10}(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b/i
      },
      {
        id: "sql-hex-encoding",
        description: "Hex-encoded string injection: 0x41414141 style (MySQL)",
        pattern: /\b0x[0-9a-f]{4,}/i
      }
    ];
    SQL_STRICT_PATTERNS = [...sql_default, ...SQL_STRICT_EXTRA];
    sql_strict_default = SQL_STRICT_PATTERNS;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/util/decode-entities.js
function decodeEntities(input) {
  if (input.indexOf("&") === -1) return input;
  return input.replace(ENTITY_RE, (match, hex, dec, name) => {
    if (name !== void 0) {
      return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : match;
    }
    const cp = hex !== void 0 ? parseInt(hex, 16) : parseInt(dec, 10);
    if (!Number.isFinite(cp) || cp > 1114111) return match;
    return String.fromCodePoint(cp);
  });
}
var NAMED, ENTITY_RE;
var init_decode_entities = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/util/decode-entities.js"() {
    NAMED = Object.freeze({
      colon: ":",
      Tab: "	",
      NewLine: "\n"
    });
    ENTITY_RE = /&(?:#[xX]0*([0-9a-fA-F]{1,6});?|#0*([0-9]{1,7});?|([a-zA-Z][a-zA-Z0-9]{1,15});)/g;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/index.js
function assertString(value2) {
  if (typeof value2 !== "string") {
    throw new TypeError(
      `is-unsafe: first argument must be a string, got ${typeof value2}`
    );
  }
}
function assertContext(context) {
  if (context instanceof RegExp) return;
  if (Array.isArray(context)) {
    if (context.length === 0) {
      throw new TypeError("is-unsafe: context must not be an empty array");
    }
    if (Array.isArray(context[0])) {
      for (const list of context) {
        if (!Array.isArray(list) || list.length === 0) {
          throw new TypeError(
            "is-unsafe: each context in the array must be a non-empty pattern array (PatternList)"
          );
        }
      }
    }
    return;
  }
  throw new TypeError(
    `is-unsafe: second argument must be a PatternList (e.g. HTML), an array of PatternLists (e.g. [HTML, XML]), or a RegExp. Got: ${typeof context}`
  );
}
function normalise(context) {
  if (context instanceof RegExp) return { lists: null, regex: context };
  if (Array.isArray(context[0])) return { lists: context, regex: null };
  return { lists: [context], regex: null };
}
function decodedCopy(value2, list) {
  if (!list.decodeEntities) return null;
  const decoded = decodeEntities(value2);
  return decoded === value2 ? null : decoded;
}
function matchList(value2, list) {
  const label = list.label ?? "CUSTOM";
  const decoded = decodedCopy(value2, list);
  for (const rule of list) {
    if (rule.pattern.test(value2) || decoded !== null && rule.pattern.test(decoded)) {
      return { context: label, id: rule.id, description: rule.description, pattern: rule.pattern };
    }
  }
  return null;
}
function isUnsafe(value2, context) {
  assertString(value2);
  assertContext(context);
  const { lists, regex } = normalise(context);
  if (regex) return regex.test(value2);
  for (const list of lists) {
    if (matchList(value2, list) !== null) return true;
  }
  return false;
}
var VALID_CONTEXTS;
var init_src4 = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/is-unsafe/src/index.js"() {
    init_html();
    init_xml();
    init_sql_strict();
    init_decode_entities();
    init_html();
    init_xml();
    init_svg();
    init_sql();
    init_shell();
    init_redos();
    init_nosql();
    init_log();
    html_default.label = "HTML";
    xml_default.label = "XML";
    svg_default.label = "SVG";
    html_default.decodeEntities = true;
    xml_default.decodeEntities = true;
    svg_default.decodeEntities = true;
    sql_default.label = "SQL";
    sql_strict_default.label = "SQL-STRICT";
    shell_default.label = "SHELL";
    redos_default.label = "REDOS";
    nosql_default.label = "NOSQL";
    log_default.label = "LOG";
    VALID_CONTEXTS = Object.freeze({
      HTML: html_default,
      XML: xml_default,
      SVG: svg_default,
      SQL: sql_default,
      "SQL-STRICT": sql_strict_default,
      SHELL: shell_default,
      REDOS: redos_default,
      NOSQL: nosql_default,
      LOG: log_default
    });
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js
function extractRawAttributes(prefixedAttrs, options) {
  if (!prefixedAttrs) return {};
  const attrs2 = options.attributesGroupName ? prefixedAttrs[options.attributesGroupName] : prefixedAttrs;
  if (!attrs2) return {};
  const rawAttrs = {};
  for (const key2 in attrs2) {
    if (key2.startsWith(options.attributeNamePrefix)) {
      const rawName = key2.substring(options.attributeNamePrefix.length);
      rawAttrs[rawName] = attrs2[key2];
    } else {
      rawAttrs[key2] = attrs2[key2];
    }
  }
  return rawAttrs;
}
function extractNamespace(rawTagName) {
  if (!rawTagName || typeof rawTagName !== "string") return void 0;
  const colonIndex = rawTagName.indexOf(":");
  if (colonIndex !== -1 && colonIndex > 0) {
    const ns = rawTagName.substring(0, colonIndex);
    if (ns !== "xmlns") {
      return ns;
    }
  }
  return void 0;
}
function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
  const options = this.options;
  if (val !== void 0) {
    if (options.trimValues && !dontTrim) {
      val = val.trim();
    }
    if (val.length > 0) {
      if (!escapeEntities) val = this.replaceEntitiesValue(val, tagName, jPath);
      const jPathOrMatcher = options.jPath ? jPath.toString() : jPath;
      const newval = options.tagValueProcessor(tagName, val, jPathOrMatcher, hasAttributes, isLeafNode);
      if (newval === null || newval === void 0) {
        return val;
      } else if (typeof newval !== typeof val || newval !== val) {
        return newval;
      } else if (options.trimValues) {
        return parseValue(val, options.parseTagValue, options.numberParseOptions);
      } else {
        const trimmedVal = val.trim();
        if (trimmedVal === val) {
          return parseValue(val, options.parseTagValue, options.numberParseOptions);
        } else {
          return val;
        }
      }
    }
  }
}
function resolveNameSpace(tagname) {
  if (this.options.removeNSPrefix) {
    const tags = tagname.split(":");
    const prefix = tagname.charAt(0) === "/" ? "/" : "";
    if (tags[0] === "xmlns") {
      return "";
    }
    if (tags.length === 2) {
      tagname = prefix + tags[1];
    }
  }
  return tagname;
}
function attrValue(match) {
  return match[3] !== void 0 ? match[3] : match[4];
}
function buildAttributesMap(attrStr, jPath, tagName, force = false) {
  const options = this.options;
  if (force === true || options.ignoreAttributes !== true && typeof attrStr === "string") {
    const matches2 = getAllMatches(attrStr, attrsRegx);
    const len = matches2.length;
    const attrs2 = {};
    const processedVals = new Array(len);
    let hasRawAttrs = false;
    const rawAttrsForMatcher = {};
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches2[i][1]);
      const oldVal = attrValue(matches2[i]);
      if (attrName.length && oldVal !== void 0) {
        let val = oldVal;
        if (options.trimValues) val = val.trim();
        val = this.replaceEntitiesValue(val, tagName, this.readonlyMatcher);
        processedVals[i] = val;
        rawAttrsForMatcher[attrName] = val;
        hasRawAttrs = true;
      }
    }
    if (hasRawAttrs && typeof jPath === "object" && jPath.updateCurrent) {
      jPath.updateCurrent(rawAttrsForMatcher);
    }
    const jPathStr = options.jPath ? jPath.toString() : this.readonlyMatcher;
    let hasAttrs = false;
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches2[i][1]);
      if (this.ignoreAttributesFn(attrName, jPathStr)) continue;
      let aName = options.attributeNamePrefix + attrName;
      if (attrName.length) {
        if (options.transformAttributeName) {
          aName = options.transformAttributeName(aName);
        }
        aName = sanitizeName(aName, options);
        if (attrValue(matches2[i]) !== void 0) {
          const oldVal = processedVals[i];
          const newVal = options.attributeValueProcessor(attrName, oldVal, jPathStr);
          if (newVal === null || newVal === void 0) {
            attrs2[aName] = oldVal;
          } else if (typeof newVal !== typeof oldVal || newVal !== oldVal) {
            attrs2[aName] = newVal;
          } else {
            attrs2[aName] = parseValue(oldVal, options.parseAttributeValue, options.numberParseOptions);
          }
          hasAttrs = true;
        } else if (options.allowBooleanAttributes) {
          attrs2[aName] = true;
          hasAttrs = true;
        }
      }
    }
    if (!hasAttrs) return;
    if (options.attributesGroupName && !options.preserveOrder) {
      const attrCollection = {};
      attrCollection[options.attributesGroupName] = attrs2;
      return attrCollection;
    }
    return attrs2;
  }
}
function getOriginalIndex(index, crlfPositions) {
  let low = 0;
  let high = crlfPositions.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (crlfPositions[middle] < index) low = middle + 1;
    else high = middle;
  }
  return index + low;
}
function addChild(currentNode, childNode, matcher, startIndex) {
  if (!this.options.captureMetaData) startIndex = void 0;
  const jPathOrMatcher = this.options.jPath ? matcher.toString() : matcher;
  const result = this.options.updateTag(childNode.tagname, jPathOrMatcher, childNode[":@"]);
  if (result === false) {
  } else if (typeof result === "string") {
    childNode.tagname = result;
    currentNode.addChild(childNode, startIndex);
  } else {
    currentNode.addChild(childNode, startIndex);
  }
}
function replaceEntitiesValue(val, tagName, jPath) {
  const entityConfig = this.options.processEntities;
  if (!entityConfig || !entityConfig.enabled) {
    return val;
  }
  if (entityConfig.allowedTags) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    const allowed = Array.isArray(entityConfig.allowedTags) ? entityConfig.allowedTags.includes(tagName) : entityConfig.allowedTags(tagName, jPathOrMatcher);
    if (!allowed) {
      return val;
    }
  }
  if (entityConfig.tagFilter) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    if (!entityConfig.tagFilter(tagName, jPathOrMatcher)) {
      return val;
    }
  }
  return this.entityDecoder.decode(val);
}
function saveTextToParentTag(textData, parentNode, matcher, isLeafNode) {
  if (textData) {
    if (isLeafNode === void 0) isLeafNode = parentNode.child.length === 0;
    textData = this.parseTextData(
      textData,
      parentNode.tagname,
      matcher,
      false,
      parentNode[":@"] ? Object.keys(parentNode[":@"]).length !== 0 : false,
      isLeafNode
    );
    if (textData !== void 0 && textData !== "")
      parentNode.add(this.options.textNodeName, textData);
    textData = "";
  }
  return textData;
}
function isItStopNode() {
  if (this.stopNodeExpressionsSet.size === 0) return false;
  return this.matcher.matchesAny(this.stopNodeExpressionsSet);
}
function tagExpWithClosingIndex(xmlData, i, closingChar = ">") {
  const len = xmlData.length;
  const closeCode0 = closingChar.charCodeAt(0);
  const closeCode1 = closingChar.length > 1 ? closingChar.charCodeAt(1) : -1;
  let result = "";
  let segmentStart = i;
  for (let index = i; index < len; index++) {
    const code = xmlData.charCodeAt(index);
    if (code === 34 || code === 39) {
      index = xmlData.indexOf(xmlData[index], index + 1);
      if (index === -1) return;
    } else if (code === closeCode0) {
      if (closeCode1 !== -1) {
        if (xmlData.charCodeAt(index + 1) === closeCode1) {
          result += xmlData.substring(segmentStart, index);
          return { data: result, index };
        }
      } else {
        result += xmlData.substring(segmentStart, index);
        return { data: result, index };
      }
    } else if (code === 9) {
      result += xmlData.substring(segmentStart, index) + " ";
      segmentStart = index + 1;
    }
  }
}
function findClosingIndex(xmlData, str, i, errMsg) {
  const closingIndex = xmlData.indexOf(str, i);
  if (closingIndex === -1) {
    throw new Error(errMsg);
  } else {
    return closingIndex + str.length - 1;
  }
}
function findClosingChar(xmlData, char, i, errMsg) {
  const closingIndex = xmlData.indexOf(char, i);
  if (closingIndex === -1) throw new Error(errMsg);
  return closingIndex;
}
function readTagExp(xmlData, i, removeNSPrefix, closingChar = ">") {
  const result = tagExpWithClosingIndex(xmlData, i + 1, closingChar);
  if (!result) return;
  let tagExp = result.data;
  const closeIndex = result.index;
  const separatorIndex = tagExp.search(/\s/);
  let tagName = tagExp;
  let attrExpPresent = true;
  if (separatorIndex !== -1) {
    tagName = tagExp.substring(0, separatorIndex);
    tagExp = tagExp.substring(separatorIndex + 1).trimStart();
  }
  const rawTagName = tagName;
  if (removeNSPrefix) {
    const colonIndex = tagName.indexOf(":");
    if (colonIndex !== -1) {
      tagName = tagName.substr(colonIndex + 1);
      attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
    }
  }
  return {
    tagName,
    tagExp,
    closeIndex,
    attrExpPresent,
    rawTagName
  };
}
function readStopNodeData(xmlData, tagName, i) {
  const startIndex = i;
  let openTagCount = 1;
  let lenient = false;
  let nextGt = -1;
  const xmllen = xmlData.length;
  for (; i < xmllen; i++) {
    if (xmlData[i] === "<") {
      const c1 = xmlData.charCodeAt(i + 1);
      if (c1 === 47) {
        const closeIndex = findClosingChar(xmlData, ">", i, `${tagName} is not closed`);
        let closeTagName = xmlData.substring(i + 2, closeIndex).trim();
        if (closeTagName === tagName) {
          openTagCount--;
          if (openTagCount === 0) {
            return {
              tagContent: xmlData.substring(startIndex, i),
              i: closeIndex
            };
          }
        }
        i = closeIndex;
      } else if (c1 === 63) {
        const closeIndex = findClosingIndex(xmlData, "?>", i + 1, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
        const closeIndex = findClosingIndex(xmlData, "-->", i + 3, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
        i = closeIndex;
      } else {
        const tagData = lenient ? void 0 : readTagExp(xmlData, i, false);
        if (tagData) {
          const openTagName = tagData.tagName;
          if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length - 1] !== "/") {
            openTagCount++;
          }
          i = tagData.closeIndex;
        } else {
          lenient = true;
          if (nextGt < i) {
            nextGt = xmlData.indexOf(">", i);
            if (nextGt === -1) return;
          }
          const nextLt = xmlData.indexOf("<", i + 1);
          if (nextLt === -1 || nextLt > nextGt) {
            const exp = xmlData.substring(i + 1, nextGt);
            const sep2 = exp.search(/\s/);
            const name = sep2 === -1 ? exp : exp.substring(0, sep2);
            if (name === tagName && exp[exp.length - 1] !== "/") openTagCount++;
            i = nextGt;
          }
        }
      }
    }
  }
}
function parseValue(val, shouldParse, options) {
  if (shouldParse && typeof val === "string") {
    const newval = val.trim();
    if (newval === "true") return true;
    else if (newval === "false") return false;
    else return toNumber(val, options);
  } else {
    if (isExist(val)) {
      return val;
    } else {
      return "";
    }
  }
}
function transformTagName(fn, tagName, tagExp, options) {
  if (fn) {
    const newTagName = fn(tagName);
    if (tagExp === tagName) {
      tagExp = newTagName;
    }
    tagName = newTagName;
  }
  tagName = sanitizeName(tagName, options);
  return { tagName, tagExp };
}
function sanitizeName(name, options) {
  if (criticalProperties.includes(name)) {
    throw new Error(`[SECURITY] Invalid name: "${name}" is a reserved JavaScript keyword that could cause prototype pollution`);
  } else if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
    return options.onDangerousProperty(name);
  }
  return name;
}
var OrderedObjParser, attrsRegx, parseXml;
var init_OrderedObjParser = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js"() {
    "use strict";
    init_util();
    init_xmlNode();
    init_DocTypeReader();
    init_strnum();
    init_ignoreAttributes();
    init_src3();
    init_src3();
    init_src();
    init_src4();
    OrderedObjParser = class {
      constructor(options, externalEntities) {
        this.options = options;
        this.currentNode = null;
        this.tagsNodeStack = [];
        this.parseXml = parseXml;
        this.parseTextData = parseTextData;
        this.resolveNameSpace = resolveNameSpace;
        this.buildAttributesMap = buildAttributesMap;
        this.isItStopNode = isItStopNode;
        this.replaceEntitiesValue = replaceEntitiesValue;
        this.readStopNodeData = readStopNodeData;
        this.saveTextToParentTag = saveTextToParentTag;
        this.addChild = addChild;
        this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
        this.entityExpansionCount = 0;
        this.currentExpandedLength = 0;
        this.doctypefound = false;
        let namedEntities = { ...XML };
        if (this.options.entityDecoder) {
          this.entityDecoder = this.options.entityDecoder;
        } else {
          if (typeof this.options.htmlEntities === "object") namedEntities = this.options.htmlEntities;
          else if (this.options.htmlEntities === true) namedEntities = { ...COMMON_HTML, ...CURRENCY };
          this.entityDecoder = new EntityDecoder({
            namedEntities: { ...namedEntities, ...externalEntities },
            numericAllowed: this.options.htmlEntities,
            limit: {
              maxTotalExpansions: this.options.processEntities.maxTotalExpansions,
              maxExpandedLength: this.options.processEntities.maxExpandedLength,
              applyLimitsTo: this.options.processEntities.appliesTo
            },
            // onExternalEntity: (name, value) => isUnsafe(value) ? 'block' : 'allow',
            onInputEntity: (name, value2) => (
              //TODO: VALID_CONTEXTS.HTML should be set only if this.options.htmlEntities
              isUnsafe(value2, [html_default, xml_default]) ? ENTITY_ACTION.BLOCK : ENTITY_ACTION.ALLOW
            )
            //postCheck: resolved => resolved
          });
        }
        this.matcher = new Matcher();
        this.readonlyMatcher = this.matcher.readOnly();
        this.isCurrentNodeStopNode = false;
        this.stopNodeExpressionsSet = new ExpressionSet();
        const stopNodesOpts = this.options.stopNodes;
        if (stopNodesOpts && stopNodesOpts.length > 0) {
          for (let i = 0; i < stopNodesOpts.length; i++) {
            const stopNodeExp = stopNodesOpts[i];
            if (typeof stopNodeExp === "string") {
              this.stopNodeExpressionsSet.add(new Expression(stopNodeExp));
            } else if (stopNodeExp instanceof Expression) {
              this.stopNodeExpressionsSet.add(stopNodeExp);
            }
          }
          this.stopNodeExpressionsSet.seal();
        }
      }
    };
    attrsRegx = /([^\s=]+)\s*(=\s*(?:"([^"]*)"|'([^']*)'))?/gm;
    parseXml = function(xmlData) {
      const options = this.options;
      const crlfPositions = options.captureMetaData ? [] : void 0;
      xmlData = xmlData.replace(/\r\n?/g, options.captureMetaData ? (newline, index) => {
        if (newline.length === 2) {
          crlfPositions.push(index - crlfPositions.length);
        }
        return "\n";
      } : "\n");
      const xmlObj = new XmlNode("!xml");
      let currentNode = xmlObj;
      let textData = "";
      this.matcher.reset();
      this.entityDecoder.reset();
      this.entityExpansionCount = 0;
      this.currentExpandedLength = 0;
      this.doctypefound = false;
      const docTypeReader = new DocTypeReader(options.processEntities);
      const xmlLen = xmlData.length;
      for (let i = 0; i < xmlLen; i++) {
        const ch = xmlData[i];
        if (ch === "<") {
          const c1 = xmlData.charCodeAt(i + 1);
          if (c1 === 47) {
            const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.");
            let tagName = xmlData.substring(i + 2, closeIndex).trim();
            if (options.removeNSPrefix) {
              const colonIndex = tagName.indexOf(":");
              if (colonIndex !== -1) {
                tagName = tagName.substr(colonIndex + 1);
              }
            }
            tagName = transformTagName(options.transformTagName, tagName, "", options).tagName;
            if (currentNode) {
              textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
            }
            const lastTagName = this.matcher.getCurrentTag();
            if (tagName && options.unpairedTagsSet.has(tagName)) {
              throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
            }
            if (lastTagName && options.unpairedTagsSet.has(lastTagName)) {
              this.matcher.pop();
              this.tagsNodeStack.pop();
            }
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
            currentNode = this.tagsNodeStack.pop() || xmlObj;
            if (options.captureMetaData && currentNode) {
              currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
            }
            textData = "";
            i = closeIndex;
          } else if (c1 === 63) {
            let tagData = readTagExp(xmlData, i, false, "?>");
            if (!tagData) throw new Error("Pi Tag is not closed.");
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
            const attsMap = this.buildAttributesMap(tagData.tagExp, this.matcher, tagData.tagName, true);
            if (attsMap) {
              const ver = attsMap[this.options.attributeNamePrefix + "version"];
              this.entityDecoder.setXmlVersion(Number(ver) || 1);
              docTypeReader.setXmlVersion(Number(ver) || 1);
            }
            if (options.ignoreDeclaration && tagData.tagName === "?xml" || options.ignorePiTags) {
            } else {
              const childNode = new XmlNode(tagData.tagName);
              childNode.add(options.textNodeName, "");
              if (tagData.tagName !== tagData.tagExp && tagData.attrExpPresent && options.ignoreAttributes !== true) {
                childNode[":@"] = attsMap;
              }
              const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
              this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
              if (options.captureMetaData) {
                currentNode.addEndIndex(getOriginalIndex(tagData.closeIndex + 2, crlfPositions));
              }
            }
            i = tagData.closeIndex + 1;
          } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
            const endIndex = findClosingIndex(xmlData, "-->", i + 4, "Comment is not closed.");
            if (options.commentPropName) {
              const comment = xmlData.substring(i + 4, endIndex - 2);
              textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
              currentNode.add(options.commentPropName, [{ [options.textNodeName]: comment }]);
            }
            i = endIndex;
          } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 68) {
            if (this.doctypefound) throw new Error("Multiple DOCTYPE declarations found.");
            this.doctypefound = true;
            const result = docTypeReader.readDocType(xmlData, i);
            this.entityDecoder.addInputEntities(result.entities);
            i = result.i;
          } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
            const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
            const tagExp = xmlData.substring(i + 9, closeIndex);
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
            let val = this.parseTextData(tagExp, currentNode.tagname, this.readonlyMatcher, true, false, true, true);
            if (val == void 0) val = "";
            if (options.cdataPropName) {
              currentNode.add(options.cdataPropName, [{ [options.textNodeName]: tagExp }]);
            } else {
              currentNode.add(options.textNodeName, val);
            }
            i = closeIndex + 2;
          } else {
            let result = readTagExp(xmlData, i, options.removeNSPrefix);
            if (!result) {
              const context = xmlData.substring(Math.max(0, i - 50), Math.min(xmlLen, i + 50));
              throw new Error(`readTagExp returned undefined at position ${i}. Context: "${context}"`);
            }
            let tagName = result.tagName;
            const rawTagName = result.rawTagName;
            let tagExp = result.tagExp;
            let attrExpPresent = result.attrExpPresent;
            let closeIndex = result.closeIndex;
            ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
            if (options.strictReservedNames && (tagName === options.commentPropName || tagName === options.cdataPropName || tagName === options.textNodeName || tagName === options.attributesGroupName)) {
              throw new Error(`Invalid tag name: ${tagName}`);
            }
            if (currentNode && textData) {
              if (currentNode.tagname !== "!xml") {
                textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher, false);
              }
            }
            const lastTag = currentNode;
            if (lastTag && options.unpairedTagsSet.has(lastTag.tagname)) {
              currentNode = this.tagsNodeStack.pop();
              this.matcher.pop();
            }
            let isSelfClosing = false;
            if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
              isSelfClosing = true;
              if (tagName[tagName.length - 1] === "/") {
                tagName = tagName.substr(0, tagName.length - 1);
                tagExp = tagName;
              } else {
                tagExp = tagExp.substr(0, tagExp.length - 1);
              }
              attrExpPresent = tagName !== tagExp;
            }
            let prefixedAttrs = null;
            let rawAttrs = {};
            let namespace = void 0;
            namespace = extractNamespace(rawTagName);
            if (tagName !== xmlObj.tagname) {
              this.matcher.push(tagName, {}, namespace);
            }
            if (tagName !== tagExp && attrExpPresent) {
              prefixedAttrs = this.buildAttributesMap(tagExp, this.matcher, tagName);
              if (prefixedAttrs) {
                rawAttrs = extractRawAttributes(prefixedAttrs, options);
              }
            }
            if (tagName !== xmlObj.tagname) {
              this.isCurrentNodeStopNode = this.isItStopNode();
            }
            const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
            if (this.isCurrentNodeStopNode) {
              let tagContent = "";
              if (isSelfClosing) {
                i = result.closeIndex;
              } else if (options.unpairedTagsSet.has(tagName)) {
                i = result.closeIndex;
              } else {
                const result2 = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
                if (!result2) throw new Error(`Unexpected end of ${rawTagName}`);
                i = result2.i;
                tagContent = result2.tagContent;
              }
              const childNode = new XmlNode(tagName);
              if (prefixedAttrs) {
                childNode[":@"] = prefixedAttrs;
              }
              childNode.add(options.textNodeName, tagContent);
              this.matcher.pop();
              this.isCurrentNodeStopNode = false;
              this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
              if (options.captureMetaData) {
                currentNode.addEndIndex(getOriginalIndex(i + 1, crlfPositions));
              }
            } else {
              if (isSelfClosing) {
                ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
                const childNode = new XmlNode(tagName);
                if (prefixedAttrs) {
                  childNode[":@"] = prefixedAttrs;
                }
                this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
                if (options.captureMetaData) {
                  currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
                }
                this.matcher.pop();
                this.isCurrentNodeStopNode = false;
              } else if (options.unpairedTagsSet.has(tagName)) {
                const childNode = new XmlNode(tagName);
                if (prefixedAttrs) {
                  childNode[":@"] = prefixedAttrs;
                }
                this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
                if (options.captureMetaData) {
                  currentNode.addEndIndex(getOriginalIndex(result.closeIndex + 1, crlfPositions));
                }
                this.matcher.pop();
                this.isCurrentNodeStopNode = false;
                i = result.closeIndex;
                continue;
              } else {
                const childNode = new XmlNode(tagName);
                if (this.tagsNodeStack.length > options.maxNestedTags) {
                  throw new Error("Maximum nested tags exceeded");
                }
                this.tagsNodeStack.push(currentNode);
                if (prefixedAttrs) {
                  childNode[":@"] = prefixedAttrs;
                }
                this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
                currentNode = childNode;
              }
              textData = "";
              i = closeIndex;
            }
          }
        } else {
          textData += xmlData[i];
        }
      }
      return xmlObj.child;
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/node2json.js
function stripAttributePrefix(attrs2, prefix) {
  if (!attrs2 || typeof attrs2 !== "object") return {};
  if (!prefix) return attrs2;
  const rawAttrs = {};
  for (const key2 in attrs2) {
    if (key2.startsWith(prefix)) {
      const rawName = key2.substring(prefix.length);
      rawAttrs[rawName] = attrs2[key2];
    } else {
      rawAttrs[key2] = attrs2[key2];
    }
  }
  return rawAttrs;
}
function prettify(node, options, matcher, readonlyMatcher) {
  return compress(node, options, matcher, readonlyMatcher);
}
function compress(arr, options, matcher, readonlyMatcher) {
  let text4;
  const compressedObj = {};
  for (let i = 0; i < arr.length; i++) {
    const tagObj = arr[i];
    const property = propName(tagObj);
    if (property !== void 0 && property !== options.textNodeName) {
      const rawAttrs = stripAttributePrefix(
        tagObj[":@"] || {},
        options.attributeNamePrefix
      );
      matcher.push(property, rawAttrs);
    }
    if (property === options.textNodeName) {
      if (text4 === void 0) text4 = tagObj[property];
      else text4 += "" + tagObj[property];
    } else if (property === void 0) {
      continue;
    } else if (tagObj[property]) {
      let val = compress(tagObj[property], options, matcher, readonlyMatcher);
      const isLeaf = isLeafTag(val, options);
      if (Object.keys(val).length === 0 && options.alwaysCreateTextNode) {
        val[options.textNodeName] = "";
      }
      if (tagObj[":@"]) {
        assignAttributes(val, tagObj[":@"], readonlyMatcher, options);
      } else if (Object.keys(val).length === 1 && val[options.textNodeName] !== void 0 && !options.alwaysCreateTextNode) {
        val = val[options.textNodeName];
      } else if (Object.keys(val).length === 0) {
        if (options.alwaysCreateTextNode) val[options.textNodeName] = "";
        else val = "";
      }
      if (tagObj[METADATA_SYMBOL2] !== void 0 && typeof val === "object" && val !== null) {
        val[METADATA_SYMBOL2] = tagObj[METADATA_SYMBOL2];
      }
      if (compressedObj[property] !== void 0 && Object.prototype.hasOwnProperty.call(compressedObj, property)) {
        if (!Array.isArray(compressedObj[property])) {
          compressedObj[property] = [compressedObj[property]];
        }
        compressedObj[property].push(val);
      } else {
        const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() : readonlyMatcher;
        if (options.isArray(property, jPathOrMatcher, isLeaf)) {
          compressedObj[property] = [val];
        } else {
          compressedObj[property] = val;
        }
      }
      if (property !== void 0 && property !== options.textNodeName) {
        matcher.pop();
      }
    }
  }
  if (typeof text4 === "string") {
    if (text4.length > 0) compressedObj[options.textNodeName] = text4;
  } else if (text4 !== void 0) compressedObj[options.textNodeName] = text4;
  return compressedObj;
}
function propName(obj) {
  const keys2 = Object.keys(obj);
  for (let i = 0; i < keys2.length; i++) {
    const key2 = keys2[i];
    if (key2 !== ":@") return key2;
  }
}
function assignAttributes(obj, attrMap, readonlyMatcher, options) {
  if (attrMap) {
    const keys2 = Object.keys(attrMap);
    const len = keys2.length;
    for (let i = 0; i < len; i++) {
      const atrrName = keys2[i];
      const rawAttrName = atrrName.startsWith(options.attributeNamePrefix) ? atrrName.substring(options.attributeNamePrefix.length) : atrrName;
      const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() + "." + rawAttrName : readonlyMatcher;
      if (options.isArray(atrrName, jPathOrMatcher, true, true)) {
        obj[atrrName] = [attrMap[atrrName]];
      } else {
        obj[atrrName] = attrMap[atrrName];
      }
    }
  }
}
function isLeafTag(obj, options) {
  const { textNodeName } = options;
  const propCount = Object.keys(obj).length;
  if (propCount === 0) {
    return true;
  }
  if (propCount === 1 && (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)) {
    return true;
  }
  return false;
}
var METADATA_SYMBOL2;
var init_node2json = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/node2json.js"() {
    "use strict";
    init_xmlNode();
    METADATA_SYMBOL2 = XmlNode.getMetaDataSymbol();
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/XMLParser.js
var XMLParser;
var init_XMLParser = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlparser/XMLParser.js"() {
    init_OptionsBuilder();
    init_OrderedObjParser();
    init_node2json();
    init_validator();
    init_xmlNode();
    XMLParser = class {
      constructor(options) {
        this.externalEntities = {};
        this.options = buildOptions(options);
      }
      /**
       * Parse XML dats to JS object 
       * @param {string|Uint8Array} xmlData 
       * @param {boolean|Object} validationOption 
       */
      parse(xmlData, validationOption) {
        if (typeof xmlData !== "string" && xmlData.toString) {
          if (xmlData instanceof Uint8Array && !(typeof Buffer !== "undefined" && Buffer.isBuffer(xmlData))) {
            xmlData = new TextDecoder("utf-8", { ignoreBOM: true }).decode(xmlData);
          } else {
            xmlData = xmlData.toString();
          }
        } else if (typeof xmlData !== "string") {
          throw new Error("XML data is accepted in String or Bytes[] form.");
        }
        if (validationOption) {
          if (validationOption === true) validationOption = {};
          const result = validate(xmlData, validationOption);
          if (result !== true) {
            throw Error(`${result.err.msg}:${result.err.line}:${result.err.col}`);
          }
        }
        const orderedObjParser = new OrderedObjParser(this.options, this.externalEntities);
        const orderedResult = orderedObjParser.parseXml(xmlData);
        if (this.options.preserveOrder || orderedResult === void 0) return orderedResult;
        else return prettify(orderedResult, this.options, orderedObjParser.matcher, orderedObjParser.readonlyMatcher);
      }
      /**
       * Add Entity which is not by default supported by this library
       * @param {string} key 
       * @param {string} value 
       */
      addEntity(key2, value2) {
        if (value2.indexOf("&") !== -1) {
          throw new Error("Entity value can't have '&'");
        } else if (key2.indexOf("&") !== -1 || key2.indexOf(";") !== -1) {
          throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'");
        } else if (value2 === "&") {
          throw new Error("An entity with value '&' is not permitted");
        } else {
          this.externalEntities[key2] = value2;
        }
      }
      /**
       * Returns a Symbol that can be used to access the metadata
       * property on a node.
       * 
       * If Symbol is not available in the environment, an ordinary property is used
       * and the name of the property is here returned.
       * 
       * The XMLMetaData property is only present when `captureMetaData`
       * is true in the options.
       */
      static getMetaDataSymbol() {
        return XmlNode.getMetaDataSymbol();
      }
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/util.js
function valToStr(val) {
  return typeof val === "number" && Object.is(val, -0) ? "-0" : String(val);
}
function safeComment(val) {
  return valToStr(val).replace(/--/g, "- -").replace(/--/g, "- -").replace(/-$/, "- ");
}
function safeCdata(val) {
  return valToStr(val).replace(/\]\]>/g, "]]]]><![CDATA[>");
}
function escapeAttribute(val) {
  return valToStr(val).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function resolveName(name, isAttribute2, options, matcher, validator) {
  if (!options.sanitizeName) return name;
  const isPI = !isAttribute2 && name[0] === "?";
  const bare = isPI ? name.slice(1) : name;
  if (validator(bare)) return name;
  const result = options.sanitizeName(bare, { isAttribute: isAttribute2, matcher: matcher.readOnly() });
  if (typeof result !== "string" || !validator(result)) {
    throw new Error(`sanitizeName returned an invalid XML name for "${bare}"`);
  }
  return isPI ? "?" + result : result;
}
var init_util2 = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/util.js"() {
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/orderedJs2Xml.js
function detectXmlVersionFromArray(jArray, options) {
  if (!Array.isArray(jArray) || jArray.length === 0) return "1.0";
  const first = jArray[0];
  const firstKey = propName2(first);
  if (firstKey === "?xml") {
    const attrs2 = first[":@"];
    if (attrs2) {
      const versionKey = options.attributeNamePrefix + "version";
      if (attrs2[versionKey]) return attrs2[versionKey];
    }
  }
  return "1.0";
}
function toXml(jArray, options) {
  let indentation = "";
  if (options.format) {
    indentation = EOL;
  }
  const stopNodeExpressions = [];
  if (options.stopNodes && Array.isArray(options.stopNodes)) {
    for (let i = 0; i < options.stopNodes.length; i++) {
      const node = options.stopNodes[i];
      if (typeof node === "string") {
        stopNodeExpressions.push(new Expression(node));
      } else if (node instanceof Expression) {
        stopNodeExpressions.push(node);
      }
    }
  }
  const xmlVersion = detectXmlVersionFromArray(jArray, options);
  const qNameValidator = createValidator("qName", { xmlVersion });
  const matcher = new Matcher();
  return arrToStr(jArray, options, indentation, matcher, stopNodeExpressions, qNameValidator);
}
function arrToStr(arr, options, indentation, matcher, stopNodeExpressions, qNameValidator) {
  let xmlStr = "";
  let isPreviousElementTag = false;
  if (options.maxNestedTags && matcher.getDepth() > options.maxNestedTags) {
    throw new Error("Maximum nested tags exceeded");
  }
  if (!Array.isArray(arr)) {
    if (arr !== void 0 && arr !== null) {
      let text4 = valToStr(arr);
      text4 = replaceEntitiesValue2(text4, options);
      return text4;
    }
    return "";
  }
  for (let i = 0; i < arr.length; i++) {
    const tagObj = arr[i];
    const rawTagName = propName2(tagObj);
    if (rawTagName === void 0) continue;
    const isSpecialName = rawTagName === options.textNodeName || rawTagName === options.cdataPropName || rawTagName === options.commentPropName;
    const tagName = isSpecialName ? rawTagName : resolveName(rawTagName, false, options, matcher, qNameValidator);
    const attrValues = extractAttributeValues(tagObj[":@"], options);
    matcher.push(tagName, attrValues);
    const isStopNode = checkStopNode(matcher, stopNodeExpressions);
    if (tagName === options.textNodeName) {
      let tagText = tagObj[rawTagName];
      if (!isStopNode) {
        tagText = options.tagValueProcessor(tagName, tagText);
        tagText = replaceEntitiesValue2(tagText, options);
      }
      tagText = valToStr(tagText);
      if (isPreviousElementTag) {
        xmlStr += indentation;
      }
      xmlStr += tagText;
      isPreviousElementTag = false;
      matcher.pop();
      continue;
    } else if (tagName === options.cdataPropName) {
      if (isPreviousElementTag) {
        xmlStr += indentation;
      }
      const val = tagObj[rawTagName][0][options.textNodeName];
      const safeVal = safeCdata(val);
      xmlStr += `<![CDATA[${safeVal}]]>`;
      isPreviousElementTag = false;
      matcher.pop();
      continue;
    } else if (tagName === options.commentPropName) {
      const val = tagObj[rawTagName][0][options.textNodeName];
      const safeVal = safeComment(val);
      xmlStr += indentation + `<!--${safeVal}-->`;
      isPreviousElementTag = true;
      matcher.pop();
      continue;
    } else if (tagName[0] === "?") {
      const attStr2 = attr_to_str(tagObj[":@"], options, isStopNode, matcher, qNameValidator);
      const tempInd = tagName === "?xml" ? "" : indentation;
      xmlStr += tempInd + `<${tagName}${attStr2}?>`;
      isPreviousElementTag = true;
      matcher.pop();
      continue;
    }
    let newIdentation = indentation;
    if (newIdentation !== "") {
      newIdentation += options.indentBy;
    }
    const attStr = attr_to_str(tagObj[":@"], options, isStopNode, matcher, qNameValidator);
    const tagStart = indentation + `<${tagName}${attStr}`;
    let tagValue;
    if (isStopNode) {
      tagValue = getRawContent(tagObj[rawTagName], options, matcher.getDepth());
    } else {
      tagValue = arrToStr(tagObj[rawTagName], options, newIdentation, matcher, stopNodeExpressions, qNameValidator);
    }
    if (options.unpairedTags.indexOf(tagName) !== -1) {
      if (options.suppressUnpairedNode) xmlStr += tagStart + ">";
      else xmlStr += tagStart + "/>";
    } else if ((!tagValue || tagValue.length === 0) && options.suppressEmptyNode) {
      xmlStr += tagStart + "/>";
    } else if (tagValue && tagValue.endsWith(">")) {
      xmlStr += tagStart + `>${tagValue}${indentation}</${tagName}>`;
    } else {
      xmlStr += tagStart + ">";
      if (tagValue && indentation !== "" && (tagValue.includes("/>") || tagValue.includes("</"))) {
        xmlStr += indentation + options.indentBy + tagValue + indentation;
      } else {
        xmlStr += tagValue;
      }
      xmlStr += `</${tagName}>`;
    }
    isPreviousElementTag = true;
    matcher.pop();
  }
  return xmlStr;
}
function extractAttributeValues(attrMap, options) {
  if (!attrMap || options.ignoreAttributes) return null;
  const attrValues = {};
  let hasAttrs = false;
  for (let attr in attrMap) {
    if (!Object.prototype.hasOwnProperty.call(attrMap, attr)) continue;
    const cleanAttrName = attr.startsWith(options.attributeNamePrefix) ? attr.substr(options.attributeNamePrefix.length) : attr;
    attrValues[cleanAttrName] = escapeAttribute(attrMap[attr]);
    hasAttrs = true;
  }
  return hasAttrs ? attrValues : null;
}
function getRawContent(arr, options, depth = 0) {
  if (options.maxNestedTags && depth > options.maxNestedTags) {
    throw new Error("Maximum nested tags exceeded");
  }
  if (!Array.isArray(arr)) {
    if (arr !== void 0 && arr !== null) {
      return valToStr(arr);
    }
    return "";
  }
  let content = "";
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    const tagName = propName2(item);
    if (tagName === options.textNodeName) {
      content += valToStr(item[tagName]);
    } else if (tagName === options.cdataPropName) {
      content += item[tagName][0][options.textNodeName];
    } else if (tagName === options.commentPropName) {
      content += item[tagName][0][options.textNodeName];
    } else if (tagName && tagName[0] === "?") {
      continue;
    } else if (tagName) {
      const attStr = attr_to_str_raw(item[":@"], options);
      const nestedContent = getRawContent(item[tagName], options, depth + 1);
      if (!nestedContent || nestedContent.length === 0) {
        content += `<${tagName}${attStr}/>`;
      } else {
        content += `<${tagName}${attStr}>${nestedContent}</${tagName}>`;
      }
    }
  }
  return content;
}
function attr_to_str_raw(attrMap, options) {
  let attrStr = "";
  if (attrMap && !options.ignoreAttributes) {
    for (let attr in attrMap) {
      if (!Object.prototype.hasOwnProperty.call(attrMap, attr)) continue;
      let attrVal = attrMap[attr];
      if (attrVal === true && options.suppressBooleanAttributes) {
        attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}`;
      } else {
        attrStr += ` ${attr.substr(options.attributeNamePrefix.length)}="${escapeAttribute(attrVal)}"`;
      }
    }
  }
  return attrStr;
}
function propName2(obj) {
  const keys2 = Object.keys(obj);
  for (let i = 0; i < keys2.length; i++) {
    const key2 = keys2[i];
    if (!Object.prototype.hasOwnProperty.call(obj, key2)) continue;
    if (key2 !== ":@") return key2;
  }
}
function attr_to_str(attrMap, options, isStopNode, matcher, qNameValidator) {
  let attrStr = "";
  if (attrMap && !options.ignoreAttributes) {
    for (let attr in attrMap) {
      if (!Object.prototype.hasOwnProperty.call(attrMap, attr)) continue;
      const cleanAttrName = attr.substr(options.attributeNamePrefix.length);
      const resolvedAttrName = isStopNode ? cleanAttrName : resolveName(cleanAttrName, true, options, matcher, qNameValidator);
      let attrVal;
      if (isStopNode) {
        attrVal = attrMap[attr];
      } else {
        attrVal = options.attributeValueProcessor(attr, attrMap[attr]);
        attrVal = replaceEntitiesValue2(attrVal, options);
      }
      if (attrVal === true && options.suppressBooleanAttributes) {
        attrStr += ` ${resolvedAttrName}`;
      } else {
        attrStr += ` ${resolvedAttrName}="${escapeAttribute(attrVal)}"`;
      }
    }
  }
  return attrStr;
}
function checkStopNode(matcher, stopNodeExpressions) {
  if (!stopNodeExpressions || stopNodeExpressions.length === 0) return false;
  for (let i = 0; i < stopNodeExpressions.length; i++) {
    if (matcher.matches(stopNodeExpressions[i])) {
      return true;
    }
  }
  return false;
}
function replaceEntitiesValue2(textValue, options) {
  if (textValue && textValue.length > 0 && options.processEntities) {
    for (let i = 0; i < options.entities.length; i++) {
      const entity = options.entities[i];
      textValue = textValue.replace(entity.regex, entity.val);
    }
  }
  return textValue;
}
var EOL;
var init_orderedJs2Xml = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/orderedJs2Xml.js"() {
    init_src3();
    init_util2();
    init_src2();
    EOL = "\n";
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/ignoreAttributes.js
function getIgnoreAttributesFn2(ignoreAttributes) {
  if (typeof ignoreAttributes === "function") {
    return ignoreAttributes;
  }
  if (Array.isArray(ignoreAttributes)) {
    return (attrName) => {
      for (const pattern of ignoreAttributes) {
        if (typeof pattern === "string" && attrName === pattern) {
          return true;
        }
        if (pattern instanceof RegExp && pattern.test(attrName)) {
          return true;
        }
      }
    };
  }
  return () => false;
}
var init_ignoreAttributes2 = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/ignoreAttributes.js"() {
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/fxb.js
function Builder(options) {
  this.options = Object.assign({}, defaultOptions3, options);
  if (this.options.stopNodes && Array.isArray(this.options.stopNodes)) {
    this.options.stopNodes = this.options.stopNodes.map((node) => {
      if (typeof node === "string" && node.startsWith("*.")) {
        return ".." + node.substring(2);
      }
      return node;
    });
  }
  this.stopNodeExpressions = [];
  if (this.options.stopNodes && Array.isArray(this.options.stopNodes)) {
    for (let i = 0; i < this.options.stopNodes.length; i++) {
      const node = this.options.stopNodes[i];
      if (typeof node === "string") {
        this.stopNodeExpressions.push(new Expression(node));
      } else if (node instanceof Expression) {
        this.stopNodeExpressions.push(node);
      }
    }
  }
  if (this.options.ignoreAttributes === true || this.options.attributesGroupName) {
    this.isAttribute = function() {
      return false;
    };
  } else {
    this.ignoreAttributesFn = getIgnoreAttributesFn2(this.options.ignoreAttributes);
    this.attrPrefixLen = this.options.attributeNamePrefix.length;
    this.isAttribute = isAttribute;
  }
  this.processTextOrObjNode = processTextOrObjNode;
  if (this.options.format) {
    this.indentate = indentate;
    this.tagEndChar = ">\n";
    this.newLine = "\n";
  } else {
    this.indentate = function() {
      return "";
    };
    this.tagEndChar = ">";
    this.newLine = "";
  }
}
function detectXmlVersionFromObj(jObj, options) {
  const decl = jObj["?xml"];
  if (decl && typeof decl === "object") {
    if (options.attributesGroupName && decl[options.attributesGroupName]) {
      const v2 = decl[options.attributesGroupName][options.attributeNamePrefix + "version"];
      if (v2) return v2;
    }
    const v = decl[options.attributeNamePrefix + "version"];
    if (v) return v;
  }
  return "1.0";
}
function processTextOrObjNode(object2, key2, level, matcher, qNameValidator) {
  const attrValues = this.extractAttributes(object2);
  matcher.push(key2, attrValues);
  const isStopNode = this.checkStopNode(matcher);
  if (isStopNode) {
    const rawContent = this.buildRawContent(object2, matcher.getDepth());
    const attrStr = this.buildAttributesForStopNode(object2);
    matcher.pop();
    return this.buildObjectNode(rawContent, key2, attrStr, level);
  }
  const result = this.j2x(object2, level + 1, matcher, qNameValidator);
  matcher.pop();
  if (key2[0] === "?") {
    return this.buildTextValNode("", key2, result.attrStr, level, matcher);
  } else if (object2[this.options.textNodeName] !== void 0 && Object.keys(object2).length === 1) {
    return this.buildTextValNode(object2[this.options.textNodeName], key2, result.attrStr, level, matcher);
  } else {
    return this.buildObjectNode(result.val, key2, result.attrStr, level);
  }
}
function indentate(level) {
  return this.options.indentBy.repeat(level);
}
function isAttribute(name) {
  if (name.startsWith(this.options.attributeNamePrefix) && name !== this.options.textNodeName) {
    return name.substr(this.attrPrefixLen);
  } else {
    return false;
  }
}
var defaultOptions3;
var init_fxb = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-builder/src/fxb.js"() {
    "use strict";
    init_orderedJs2Xml();
    init_ignoreAttributes2();
    init_src3();
    init_util2();
    init_src2();
    defaultOptions3 = {
      attributeNamePrefix: "@_",
      attributesGroupName: false,
      textNodeName: "#text",
      ignoreAttributes: true,
      cdataPropName: false,
      format: false,
      indentBy: "  ",
      suppressEmptyNode: false,
      suppressUnpairedNode: true,
      suppressBooleanAttributes: true,
      tagValueProcessor: function(key2, a) {
        return a;
      },
      attributeValueProcessor: function(attrName, a) {
        return a;
      },
      preserveOrder: false,
      commentPropName: false,
      unpairedTags: [],
      entities: [
        { regex: new RegExp("&", "g"), val: "&amp;" },
        //it must be on top
        { regex: new RegExp(">", "g"), val: "&gt;" },
        { regex: new RegExp("<", "g"), val: "&lt;" },
        { regex: new RegExp("'", "g"), val: "&apos;" },
        { regex: new RegExp('"', "g"), val: "&quot;" }
      ],
      processEntities: true,
      stopNodes: [],
      // transformTagName: false,
      // transformAttributeName: false,
      oneListGroup: false,
      maxNestedTags: 100,
      jPath: true,
      // When true, callbacks receive string jPath; when false, receive Matcher instance
      sanitizeName: false
      // false = allow all names as-is (default, backward-compatible).
      // Set to a function (name, { isAttribute, matcher }) => string to
      // validate/sanitize tag and attribute names. Throw inside the function
      // to reject an invalid name.
    };
    Builder.prototype.build = function(jObj) {
      if (this.options.preserveOrder) {
        return toXml(jObj, this.options);
      } else {
        if (Array.isArray(jObj) && this.options.arrayNodeName && this.options.arrayNodeName.length > 1) {
          jObj = {
            [this.options.arrayNodeName]: jObj
          };
        }
        const matcher = new Matcher();
        const xmlVersion = detectXmlVersionFromObj(jObj, this.options);
        const qNameValidator = createValidator("qName", { xmlVersion });
        return this.j2x(jObj, 0, matcher, qNameValidator).val;
      }
    };
    Builder.prototype.j2x = function(jObj, level, matcher, qNameValidator) {
      let attrStr = "";
      let val = "";
      if (this.options.maxNestedTags && matcher.getDepth() >= this.options.maxNestedTags) {
        throw new Error("Maximum nested tags exceeded");
      }
      const jPath = this.options.jPath ? matcher.toString() : matcher;
      const isCurrentStopNode = this.checkStopNode(matcher);
      for (let key2 in jObj) {
        if (!Object.prototype.hasOwnProperty.call(jObj, key2)) continue;
        const isSpecialKey = key2 === this.options.textNodeName || key2 === this.options.cdataPropName || key2 === this.options.commentPropName || this.options.attributesGroupName && key2 === this.options.attributesGroupName || this.isAttribute(key2);
        const resolvedKey = isSpecialKey ? key2 : resolveName(key2, false, this.options, matcher, qNameValidator);
        if (typeof jObj[key2] === "undefined") {
          if (this.isAttribute(key2)) {
            val += "";
          }
        } else if (jObj[key2] === null) {
          if (this.isAttribute(key2)) {
            val += "";
          } else if (resolvedKey === this.options.cdataPropName || resolvedKey === this.options.commentPropName) {
            val += "";
          } else if (resolvedKey[0] === "?") {
            val += this.indentate(level) + "<" + resolvedKey + "?" + this.tagEndChar;
          } else {
            val += this.indentate(level) + "<" + resolvedKey + "/" + this.tagEndChar;
          }
        } else if (jObj[key2] instanceof Date) {
          val += this.buildTextValNode(jObj[key2], resolvedKey, "", level, matcher);
        } else if (typeof jObj[key2] !== "object") {
          const attr = this.isAttribute(key2);
          if (attr && !this.ignoreAttributesFn(attr, jPath)) {
            const resolvedAttr = resolveName(attr, true, this.options, matcher, qNameValidator);
            attrStr += this.buildAttrPairStr(resolvedAttr, valToStr(jObj[key2]), isCurrentStopNode);
          } else if (!attr) {
            if (key2 === this.options.textNodeName) {
              let newval = this.options.tagValueProcessor(key2, valToStr(jObj[key2]));
              val += this.replaceEntitiesValue(newval);
            } else {
              matcher.push(resolvedKey);
              const isStopNode = this.checkStopNode(matcher);
              matcher.pop();
              if (isStopNode) {
                const textValue = valToStr(jObj[key2]);
                if (textValue === "") {
                  val += this.indentate(level) + "<" + resolvedKey + this.closeTag(resolvedKey) + this.tagEndChar;
                } else {
                  val += this.indentate(level) + "<" + resolvedKey + ">" + textValue + "</" + resolvedKey + this.tagEndChar;
                }
              } else {
                val += this.buildTextValNode(jObj[key2], resolvedKey, "", level, matcher);
              }
            }
          }
        } else if (Array.isArray(jObj[key2])) {
          const arrLen = jObj[key2].length;
          let listTagVal = "";
          let listTagAttr = "";
          for (let j = 0; j < arrLen; j++) {
            const item = jObj[key2][j];
            if (typeof item === "undefined") {
            } else if (item === null) {
              if (resolvedKey[0] === "?") val += this.indentate(level) + "<" + resolvedKey + "?" + this.tagEndChar;
              else val += this.indentate(level) + "<" + resolvedKey + "/" + this.tagEndChar;
            } else if (typeof item === "object") {
              if (this.options.oneListGroup) {
                matcher.push(resolvedKey);
                const result = this.j2x(item, level + 1, matcher, qNameValidator);
                matcher.pop();
                listTagVal += result.val;
                if (this.options.attributesGroupName && item.hasOwnProperty(this.options.attributesGroupName)) {
                  listTagAttr += result.attrStr;
                }
              } else {
                listTagVal += this.processTextOrObjNode(item, resolvedKey, level, matcher, qNameValidator);
              }
            } else {
              if (this.options.oneListGroup) {
                let textValue = this.options.tagValueProcessor(resolvedKey, item);
                textValue = this.replaceEntitiesValue(textValue);
                textValue = valToStr(textValue);
                listTagVal += textValue;
              } else {
                matcher.push(resolvedKey);
                const isStopNode = this.checkStopNode(matcher);
                matcher.pop();
                if (isStopNode) {
                  const textValue = valToStr(item);
                  if (textValue === "") {
                    listTagVal += this.indentate(level) + "<" + resolvedKey + this.closeTag(resolvedKey) + this.tagEndChar;
                  } else {
                    listTagVal += this.indentate(level) + "<" + resolvedKey + ">" + textValue + "</" + resolvedKey + this.tagEndChar;
                  }
                } else {
                  listTagVal += this.buildTextValNode(item, resolvedKey, "", level, matcher);
                }
              }
            }
          }
          if (this.options.oneListGroup) {
            listTagVal = this.buildObjectNode(listTagVal, resolvedKey, listTagAttr, level);
          }
          val += listTagVal;
        } else {
          if (this.options.attributesGroupName && key2 === this.options.attributesGroupName) {
            const Ks = Object.keys(jObj[key2]);
            const L = Ks.length;
            for (let j = 0; j < L; j++) {
              const resolvedAttr = resolveName(Ks[j], true, this.options, matcher, qNameValidator);
              attrStr += this.buildAttrPairStr(resolvedAttr, valToStr(jObj[key2][Ks[j]]), isCurrentStopNode);
            }
          } else {
            val += this.processTextOrObjNode(jObj[key2], resolvedKey, level, matcher, qNameValidator);
          }
        }
      }
      return { attrStr, val };
    };
    Builder.prototype.buildAttrPairStr = function(attrName, val, isStopNode) {
      if (!isStopNode) {
        val = this.options.attributeValueProcessor(attrName, valToStr(val));
        val = this.replaceEntitiesValue(val);
      }
      if (this.options.suppressBooleanAttributes && val === "true") {
        return " " + attrName;
      } else return " " + attrName + '="' + escapeAttribute(val) + '"';
    };
    Builder.prototype.extractAttributes = function(obj) {
      if (!obj || typeof obj !== "object") return null;
      const attrValues = {};
      let hasAttrs = false;
      if (this.options.attributesGroupName && obj[this.options.attributesGroupName]) {
        const attrGroup = obj[this.options.attributesGroupName];
        for (let attrKey in attrGroup) {
          if (!Object.prototype.hasOwnProperty.call(attrGroup, attrKey)) continue;
          const cleanKey = attrKey.startsWith(this.options.attributeNamePrefix) ? attrKey.substring(this.options.attributeNamePrefix.length) : attrKey;
          attrValues[cleanKey] = escapeAttribute(attrGroup[attrKey]);
          hasAttrs = true;
        }
      } else {
        for (let key2 in obj) {
          if (!Object.prototype.hasOwnProperty.call(obj, key2)) continue;
          const attr = this.isAttribute(key2);
          if (attr) {
            attrValues[attr] = escapeAttribute(obj[key2]);
            hasAttrs = true;
          }
        }
      }
      return hasAttrs ? attrValues : null;
    };
    Builder.prototype.buildRawContent = function(obj, depth = 0) {
      if (this.options.maxNestedTags && depth >= this.options.maxNestedTags) {
        throw new Error("Maximum nested tags exceeded");
      }
      if (typeof obj === "string") {
        return obj;
      }
      if (typeof obj !== "object" || obj === null) {
        return String(obj);
      }
      if (obj[this.options.textNodeName] !== void 0) {
        return obj[this.options.textNodeName];
      }
      let content = "";
      for (let key2 in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, key2)) continue;
        if (this.isAttribute(key2)) continue;
        if (this.options.attributesGroupName && key2 === this.options.attributesGroupName) continue;
        const value2 = obj[key2];
        if (key2 === this.options.textNodeName) {
          content += value2;
        } else if (Array.isArray(value2)) {
          for (let item of value2) {
            if (typeof item === "string" || typeof item === "number") {
              content += `<${key2}>${item}</${key2}>`;
            } else if (typeof item === "object" && item !== null) {
              const nestedContent = this.buildRawContent(item, depth + 1);
              const nestedAttrs = this.buildAttributesForStopNode(item);
              if (nestedContent === "") {
                content += `<${key2}${nestedAttrs}/>`;
              } else {
                content += `<${key2}${nestedAttrs}>${nestedContent}</${key2}>`;
              }
            }
          }
        } else if (typeof value2 === "object" && value2 !== null) {
          const nestedContent = this.buildRawContent(value2, depth + 1);
          const nestedAttrs = this.buildAttributesForStopNode(value2);
          if (nestedContent === "") {
            content += `<${key2}${nestedAttrs}/>`;
          } else {
            content += `<${key2}${nestedAttrs}>${nestedContent}</${key2}>`;
          }
        } else {
          content += `<${key2}>${value2}</${key2}>`;
        }
      }
      return content;
    };
    Builder.prototype.buildAttributesForStopNode = function(obj) {
      if (!obj || typeof obj !== "object") return "";
      let attrStr = "";
      if (this.options.attributesGroupName && obj[this.options.attributesGroupName]) {
        const attrGroup = obj[this.options.attributesGroupName];
        for (let attrKey in attrGroup) {
          if (!Object.prototype.hasOwnProperty.call(attrGroup, attrKey)) continue;
          const cleanKey = attrKey.startsWith(this.options.attributeNamePrefix) ? attrKey.substring(this.options.attributeNamePrefix.length) : attrKey;
          const val = attrGroup[attrKey];
          if (val === true && this.options.suppressBooleanAttributes) {
            attrStr += " " + cleanKey;
          } else {
            attrStr += " " + cleanKey + '="' + escapeAttribute(val) + '"';
          }
        }
      } else {
        for (let key2 in obj) {
          if (!Object.prototype.hasOwnProperty.call(obj, key2)) continue;
          const attr = this.isAttribute(key2);
          if (attr) {
            const val = obj[key2];
            if (val === true && this.options.suppressBooleanAttributes) {
              attrStr += " " + attr;
            } else {
              attrStr += " " + attr + '="' + escapeAttribute(val) + '"';
            }
          }
        }
      }
      return attrStr;
    };
    Builder.prototype.buildObjectNode = function(val, key2, attrStr, level) {
      if (val === "") {
        if (key2[0] === "?") return this.indentate(level) + "<" + key2 + attrStr + "?" + this.tagEndChar;
        else {
          return this.indentate(level) + "<" + key2 + attrStr + this.closeTag(key2) + this.tagEndChar;
        }
      } else if (key2[0] === "?") {
        return this.indentate(level) + "<" + key2 + attrStr + "?" + this.tagEndChar;
      } else {
        let tagEndExp = "</" + key2 + this.tagEndChar;
        let piClosingChar = "";
        if (key2[0] === "?") {
          piClosingChar = "?";
          tagEndExp = "";
        }
        if ((attrStr || attrStr === "") && val.indexOf("<") === -1) {
          return this.indentate(level) + "<" + key2 + attrStr + piClosingChar + ">" + val + tagEndExp;
        } else if (this.options.commentPropName !== false && key2 === this.options.commentPropName && piClosingChar.length === 0) {
          return this.indentate(level) + `<!--${safeComment(val)}-->` + this.newLine;
        } else {
          return this.indentate(level) + "<" + key2 + attrStr + piClosingChar + this.tagEndChar + val + this.indentate(level) + tagEndExp;
        }
      }
    };
    Builder.prototype.closeTag = function(key2) {
      let closeTag = "";
      if (this.options.unpairedTags.indexOf(key2) !== -1) {
        if (!this.options.suppressUnpairedNode) closeTag = "/";
      } else if (this.options.suppressEmptyNode) {
        closeTag = "/";
      } else {
        closeTag = `></${key2}`;
      }
      return closeTag;
    };
    Builder.prototype.checkStopNode = function(matcher) {
      if (!this.stopNodeExpressions || this.stopNodeExpressions.length === 0) return false;
      for (let i = 0; i < this.stopNodeExpressions.length; i++) {
        if (matcher.matches(this.stopNodeExpressions[i])) {
          return true;
        }
      }
      return false;
    };
    Builder.prototype.buildTextValNode = function(val, key2, attrStr, level, matcher) {
      if (this.options.cdataPropName !== false && key2 === this.options.cdataPropName) {
        const safeVal = safeCdata(val);
        return this.indentate(level) + `<![CDATA[${safeVal}]]>` + this.newLine;
      } else if (this.options.commentPropName !== false && key2 === this.options.commentPropName) {
        const safeVal = safeComment(val);
        return this.indentate(level) + `<!--${safeVal}-->` + this.newLine;
      } else if (key2[0] === "?") {
        return this.indentate(level) + "<" + key2 + attrStr + "?" + this.tagEndChar;
      } else {
        let textValue = this.options.tagValueProcessor(key2, val);
        textValue = this.replaceEntitiesValue(textValue);
        textValue = valToStr(textValue);
        if (textValue === "") {
          return this.indentate(level) + "<" + key2 + attrStr + this.closeTag(key2) + this.tagEndChar;
        } else {
          return this.indentate(level) + "<" + key2 + attrStr + ">" + textValue + "</" + key2 + this.tagEndChar;
        }
      }
    };
    Builder.prototype.replaceEntitiesValue = function(textValue) {
      if (textValue && textValue.length > 0 && this.options.processEntities) {
        for (let i = 0; i < this.options.entities.length; i++) {
          const entity = this.options.entities[i];
          textValue = textValue.replace(entity.regex, entity.val);
        }
      }
      return textValue;
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlbuilder/json2xml.js
var json2xml_default;
var init_json2xml = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/xmlbuilder/json2xml.js"() {
    init_fxb();
    init_fxb();
    json2xml_default = Builder;
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/fxp.js
var fxp_exports = {};
__export(fxp_exports, {
  XMLBuilder: () => json2xml_default,
  XMLParser: () => XMLParser,
  XMLValidator: () => XMLValidator
});
var XMLValidator;
var init_fxp = __esm({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/fast-xml-parser/src/fxp.js"() {
    "use strict";
    init_validator();
    init_XMLParser();
    init_json2xml();
    XMLValidator = {
      validate
    };
  }
});

// ../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@tonejs/midi/build/Midi.js
var require_Midi = __commonJS({
  "../../../Codex/Guitar Companion/Ontwikkeling/node_modules/@tonejs/midi/build/Midi.js"(exports2, module2) {
    !(function(t2, e) {
      if ("object" == typeof exports2 && "object" == typeof module2) module2.exports = e();
      else if ("function" == typeof define && define.amd) define([], e);
      else {
        var r = e();
        for (var n in r) ("object" == typeof exports2 ? exports2 : t2)[n] = r[n];
      }
    })("undefined" != typeof self ? self : exports2, (function() {
      return (() => {
        var t2 = { 507: (t3, e2, r2) => {
          "use strict";
          function n(t4) {
            var e3 = [];
            return i(t4, e3), e3;
          }
          function i(t4, e3) {
            for (var r3 = 0; r3 < t4.length; r3++) {
              var n2 = t4[r3];
              Array.isArray(n2) ? i(n2, e3) : e3.push(n2);
            }
          }
          r2.r(e2), r2.d(e2, { flatten: () => n });
        }, 289: (t3, e2, r2) => {
          e2.parseMidi = r2(666), e2.writeMidi = r2(865);
        }, 666: (t3) => {
          function e2(t4) {
            for (var e3, n = new r2(t4), i = []; !n.eof(); ) {
              var a = o();
              i.push(a);
            }
            return i;
            function o() {
              var t5 = {};
              t5.deltaTime = n.readVarInt();
              var r3 = n.readUInt8();
              if (240 == (240 & r3)) {
                if (255 !== r3) {
                  if (240 == r3) return t5.type = "sysEx", a2 = n.readVarInt(), t5.data = n.readBytes(a2), t5;
                  if (247 == r3) return t5.type = "endSysEx", a2 = n.readVarInt(), t5.data = n.readBytes(a2), t5;
                  throw "Unrecognised MIDI event type byte: " + r3;
                }
                t5.meta = true;
                var i2 = n.readUInt8(), a2 = n.readVarInt();
                switch (i2) {
                  case 0:
                    if (t5.type = "sequenceNumber", 2 !== a2) throw "Expected length for sequenceNumber event is 2, got " + a2;
                    return t5.number = n.readUInt16(), t5;
                  case 1:
                    return t5.type = "text", t5.text = n.readString(a2), t5;
                  case 2:
                    return t5.type = "copyrightNotice", t5.text = n.readString(a2), t5;
                  case 3:
                    return t5.type = "trackName", t5.text = n.readString(a2), t5;
                  case 4:
                    return t5.type = "instrumentName", t5.text = n.readString(a2), t5;
                  case 5:
                    return t5.type = "lyrics", t5.text = n.readString(a2), t5;
                  case 6:
                    return t5.type = "marker", t5.text = n.readString(a2), t5;
                  case 7:
                    return t5.type = "cuePoint", t5.text = n.readString(a2), t5;
                  case 32:
                    if (t5.type = "channelPrefix", 1 != a2) throw "Expected length for channelPrefix event is 1, got " + a2;
                    return t5.channel = n.readUInt8(), t5;
                  case 33:
                    if (t5.type = "portPrefix", 1 != a2) throw "Expected length for portPrefix event is 1, got " + a2;
                    return t5.port = n.readUInt8(), t5;
                  case 47:
                    if (t5.type = "endOfTrack", 0 != a2) throw "Expected length for endOfTrack event is 0, got " + a2;
                    return t5;
                  case 81:
                    if (t5.type = "setTempo", 3 != a2) throw "Expected length for setTempo event is 3, got " + a2;
                    return t5.microsecondsPerBeat = n.readUInt24(), t5;
                  case 84:
                    if (t5.type = "smpteOffset", 5 != a2) throw "Expected length for smpteOffset event is 5, got " + a2;
                    var o2 = n.readUInt8();
                    return t5.frameRate = { 0: 24, 32: 25, 64: 29, 96: 30 }[96 & o2], t5.hour = 31 & o2, t5.min = n.readUInt8(), t5.sec = n.readUInt8(), t5.frame = n.readUInt8(), t5.subFrame = n.readUInt8(), t5;
                  case 88:
                    if (t5.type = "timeSignature", 4 != a2) throw "Expected length for timeSignature event is 4, got " + a2;
                    return t5.numerator = n.readUInt8(), t5.denominator = 1 << n.readUInt8(), t5.metronome = n.readUInt8(), t5.thirtyseconds = n.readUInt8(), t5;
                  case 89:
                    if (t5.type = "keySignature", 2 != a2) throw "Expected length for keySignature event is 2, got " + a2;
                    return t5.key = n.readInt8(), t5.scale = n.readUInt8(), t5;
                  case 127:
                    return t5.type = "sequencerSpecific", t5.data = n.readBytes(a2), t5;
                  default:
                    return t5.type = "unknownMeta", t5.data = n.readBytes(a2), t5.metatypeByte = i2, t5;
                }
              } else {
                var s;
                if (0 == (128 & r3)) {
                  if (null === e3) throw "Running status byte encountered before status byte";
                  s = r3, r3 = e3, t5.running = true;
                } else s = n.readUInt8(), e3 = r3;
                var c = r3 >> 4;
                switch (t5.channel = 15 & r3, c) {
                  case 8:
                    return t5.type = "noteOff", t5.noteNumber = s, t5.velocity = n.readUInt8(), t5;
                  case 9:
                    var u = n.readUInt8();
                    return t5.type = 0 === u ? "noteOff" : "noteOn", t5.noteNumber = s, t5.velocity = u, 0 === u && (t5.byte9 = true), t5;
                  case 10:
                    return t5.type = "noteAftertouch", t5.noteNumber = s, t5.amount = n.readUInt8(), t5;
                  case 11:
                    return t5.type = "controller", t5.controllerType = s, t5.value = n.readUInt8(), t5;
                  case 12:
                    return t5.type = "programChange", t5.programNumber = s, t5;
                  case 13:
                    return t5.type = "channelAftertouch", t5.amount = s, t5;
                  case 14:
                    return t5.type = "pitchBend", t5.value = s + (n.readUInt8() << 7) - 8192, t5;
                  default:
                    throw "Unrecognised MIDI event type: " + c;
                }
              }
            }
          }
          function r2(t4) {
            this.buffer = t4, this.bufferLen = this.buffer.length, this.pos = 0;
          }
          r2.prototype.eof = function() {
            return this.pos >= this.bufferLen;
          }, r2.prototype.readUInt8 = function() {
            var t4 = this.buffer[this.pos];
            return this.pos += 1, t4;
          }, r2.prototype.readInt8 = function() {
            var t4 = this.readUInt8();
            return 128 & t4 ? t4 - 256 : t4;
          }, r2.prototype.readUInt16 = function() {
            return (this.readUInt8() << 8) + this.readUInt8();
          }, r2.prototype.readInt16 = function() {
            var t4 = this.readUInt16();
            return 32768 & t4 ? t4 - 65536 : t4;
          }, r2.prototype.readUInt24 = function() {
            return (this.readUInt8() << 16) + (this.readUInt8() << 8) + this.readUInt8();
          }, r2.prototype.readInt24 = function() {
            var t4 = this.readUInt24();
            return 8388608 & t4 ? t4 - 16777216 : t4;
          }, r2.prototype.readUInt32 = function() {
            return (this.readUInt8() << 24) + (this.readUInt8() << 16) + (this.readUInt8() << 8) + this.readUInt8();
          }, r2.prototype.readBytes = function(t4) {
            var e3 = this.buffer.slice(this.pos, this.pos + t4);
            return this.pos += t4, e3;
          }, r2.prototype.readString = function(t4) {
            var e3 = this.readBytes(t4);
            return String.fromCharCode.apply(null, e3);
          }, r2.prototype.readVarInt = function() {
            for (var t4 = 0; !this.eof(); ) {
              var e3 = this.readUInt8();
              if (!(128 & e3)) return t4 + e3;
              t4 += 127 & e3, t4 <<= 7;
            }
            return t4;
          }, r2.prototype.readChunk = function() {
            var t4 = this.readString(4), e3 = this.readUInt32();
            return { id: t4, length: e3, data: this.readBytes(e3) };
          }, t3.exports = function(t4) {
            var n = new r2(t4), i = n.readChunk();
            if ("MThd" != i.id) throw "Bad MIDI file.  Expected 'MHdr', got: '" + i.id + "'";
            for (var a = (function(t5) {
              var e3 = new r2(t5), n2 = { format: e3.readUInt16(), numTracks: e3.readUInt16() }, i2 = e3.readUInt16();
              return 32768 & i2 ? (n2.framesPerSecond = 256 - (i2 >> 8), n2.ticksPerFrame = 255 & i2) : n2.ticksPerBeat = i2, n2;
            })(i.data), o = [], s = 0; !n.eof() && s < a.numTracks; s++) {
              var c = n.readChunk();
              if ("MTrk" != c.id) throw "Bad MIDI file.  Expected 'MTrk', got: '" + c.id + "'";
              var u = e2(c.data);
              o.push(u);
            }
            return { header: a, tracks: o };
          };
        }, 865: (t3) => {
          function e2(t4, e3, i) {
            var a, o = new n(), s = e3.length, c = null;
            for (a = 0; a < s; a++) false !== i.running && (i.running || e3[a].running) || (c = null), c = r2(o, e3[a], c, i.useByte9ForNoteOff);
            t4.writeChunk("MTrk", o.buffer);
          }
          function r2(t4, e3, r3, n2) {
            var i = e3.type, a = e3.deltaTime, o = e3.text || "", s = e3.data || [], c = null;
            switch (t4.writeVarInt(a), i) {
              case "sequenceNumber":
                t4.writeUInt8(255), t4.writeUInt8(0), t4.writeVarInt(2), t4.writeUInt16(e3.number);
                break;
              case "text":
                t4.writeUInt8(255), t4.writeUInt8(1), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "copyrightNotice":
                t4.writeUInt8(255), t4.writeUInt8(2), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "trackName":
                t4.writeUInt8(255), t4.writeUInt8(3), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "instrumentName":
                t4.writeUInt8(255), t4.writeUInt8(4), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "lyrics":
                t4.writeUInt8(255), t4.writeUInt8(5), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "marker":
                t4.writeUInt8(255), t4.writeUInt8(6), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "cuePoint":
                t4.writeUInt8(255), t4.writeUInt8(7), t4.writeVarInt(o.length), t4.writeString(o);
                break;
              case "channelPrefix":
                t4.writeUInt8(255), t4.writeUInt8(32), t4.writeVarInt(1), t4.writeUInt8(e3.channel);
                break;
              case "portPrefix":
                t4.writeUInt8(255), t4.writeUInt8(33), t4.writeVarInt(1), t4.writeUInt8(e3.port);
                break;
              case "endOfTrack":
                t4.writeUInt8(255), t4.writeUInt8(47), t4.writeVarInt(0);
                break;
              case "setTempo":
                t4.writeUInt8(255), t4.writeUInt8(81), t4.writeVarInt(3), t4.writeUInt24(e3.microsecondsPerBeat);
                break;
              case "smpteOffset":
                t4.writeUInt8(255), t4.writeUInt8(84), t4.writeVarInt(5);
                var u = 31 & e3.hour | { 24: 0, 25: 32, 29: 64, 30: 96 }[e3.frameRate];
                t4.writeUInt8(u), t4.writeUInt8(e3.min), t4.writeUInt8(e3.sec), t4.writeUInt8(e3.frame), t4.writeUInt8(e3.subFrame);
                break;
              case "timeSignature":
                t4.writeUInt8(255), t4.writeUInt8(88), t4.writeVarInt(4), t4.writeUInt8(e3.numerator);
                var h = 255 & Math.floor(Math.log(e3.denominator) / Math.LN2);
                t4.writeUInt8(h), t4.writeUInt8(e3.metronome), t4.writeUInt8(e3.thirtyseconds || 8);
                break;
              case "keySignature":
                t4.writeUInt8(255), t4.writeUInt8(89), t4.writeVarInt(2), t4.writeInt8(e3.key), t4.writeUInt8(e3.scale);
                break;
              case "sequencerSpecific":
                t4.writeUInt8(255), t4.writeUInt8(127), t4.writeVarInt(s.length), t4.writeBytes(s);
                break;
              case "unknownMeta":
                null != e3.metatypeByte && (t4.writeUInt8(255), t4.writeUInt8(e3.metatypeByte), t4.writeVarInt(s.length), t4.writeBytes(s));
                break;
              case "sysEx":
                t4.writeUInt8(240), t4.writeVarInt(s.length), t4.writeBytes(s);
                break;
              case "endSysEx":
                t4.writeUInt8(247), t4.writeVarInt(s.length), t4.writeBytes(s);
                break;
              case "noteOff":
                (c = (false !== n2 && e3.byte9 || n2 && 0 == e3.velocity ? 144 : 128) | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.noteNumber), t4.writeUInt8(e3.velocity);
                break;
              case "noteOn":
                (c = 144 | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.noteNumber), t4.writeUInt8(e3.velocity);
                break;
              case "noteAftertouch":
                (c = 160 | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.noteNumber), t4.writeUInt8(e3.amount);
                break;
              case "controller":
                (c = 176 | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.controllerType), t4.writeUInt8(e3.value);
                break;
              case "programChange":
                (c = 192 | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.programNumber);
                break;
              case "channelAftertouch":
                (c = 208 | e3.channel) !== r3 && t4.writeUInt8(c), t4.writeUInt8(e3.amount);
                break;
              case "pitchBend":
                (c = 224 | e3.channel) !== r3 && t4.writeUInt8(c);
                var f = 8192 + e3.value, p = 127 & f, l = f >> 7 & 127;
                t4.writeUInt8(p), t4.writeUInt8(l);
                break;
              default:
                throw "Unrecognized event type: " + i;
            }
            return c;
          }
          function n() {
            this.buffer = [];
          }
          n.prototype.writeUInt8 = function(t4) {
            this.buffer.push(255 & t4);
          }, n.prototype.writeInt8 = n.prototype.writeUInt8, n.prototype.writeUInt16 = function(t4) {
            var e3 = t4 >> 8 & 255, r3 = 255 & t4;
            this.writeUInt8(e3), this.writeUInt8(r3);
          }, n.prototype.writeInt16 = n.prototype.writeUInt16, n.prototype.writeUInt24 = function(t4) {
            var e3 = t4 >> 16 & 255, r3 = t4 >> 8 & 255, n2 = 255 & t4;
            this.writeUInt8(e3), this.writeUInt8(r3), this.writeUInt8(n2);
          }, n.prototype.writeInt24 = n.prototype.writeUInt24, n.prototype.writeUInt32 = function(t4) {
            var e3 = t4 >> 24 & 255, r3 = t4 >> 16 & 255, n2 = t4 >> 8 & 255, i = 255 & t4;
            this.writeUInt8(e3), this.writeUInt8(r3), this.writeUInt8(n2), this.writeUInt8(i);
          }, n.prototype.writeInt32 = n.prototype.writeUInt32, n.prototype.writeBytes = function(t4) {
            this.buffer = this.buffer.concat(Array.prototype.slice.call(t4, 0));
          }, n.prototype.writeString = function(t4) {
            var e3, r3 = t4.length, n2 = [];
            for (e3 = 0; e3 < r3; e3++) n2.push(t4.codePointAt(e3));
            this.writeBytes(n2);
          }, n.prototype.writeVarInt = function(t4) {
            if (t4 < 0) throw "Cannot write negative variable-length integer";
            if (t4 <= 127) this.writeUInt8(t4);
            else {
              var e3 = t4, r3 = [];
              for (r3.push(127 & e3), e3 >>= 7; e3; ) {
                var n2 = 127 & e3 | 128;
                r3.push(n2), e3 >>= 7;
              }
              this.writeBytes(r3.reverse());
            }
          }, n.prototype.writeChunk = function(t4, e3) {
            this.writeString(t4), this.writeUInt32(e3.length), this.writeBytes(e3);
          }, t3.exports = function(t4, r3) {
            if ("object" != typeof t4) throw "Invalid MIDI data";
            r3 = r3 || {};
            var i, a = t4.header || {}, o = t4.tracks || [], s = o.length, c = new n();
            for ((function(t5, e3, r4) {
              var i2 = null == e3.format ? 1 : e3.format, a2 = 128;
              e3.timeDivision ? a2 = e3.timeDivision : e3.ticksPerFrame && e3.framesPerSecond ? a2 = -(255 & e3.framesPerSecond) << 8 | 255 & e3.ticksPerFrame : e3.ticksPerBeat && (a2 = 32767 & e3.ticksPerBeat);
              var o2 = new n();
              o2.writeUInt16(i2), o2.writeUInt16(r4), o2.writeUInt16(a2), t5.writeChunk("MThd", o2.buffer);
            })(c, a, s), i = 0; i < s; i++) e2(c, o[i], r3);
            return c.buffer;
          };
        }, 805: (t3, e2) => {
          "use strict";
          function r2(t4, e3, r3) {
            void 0 === r3 && (r3 = "ticks");
            var n = 0, i = t4.length, a = i;
            if (i > 0 && t4[i - 1][r3] <= e3) return i - 1;
            for (; n < a; ) {
              var o = Math.floor(n + (a - n) / 2), s = t4[o], c = t4[o + 1];
              if (s[r3] === e3) {
                for (var u = o; u < t4.length; u++) t4[u][r3] === e3 && (o = u);
                return o;
              }
              if (s[r3] < e3 && c[r3] > e3) return o;
              s[r3] > e3 ? a = o : s[r3] < e3 && (n = o + 1);
            }
            return -1;
          }
          Object.defineProperty(e2, "__esModule", { value: true }), e2.insert = e2.search = void 0, e2.search = r2, e2.insert = function(t4, e3, n) {
            if (void 0 === n && (n = "ticks"), t4.length) {
              var i = r2(t4, e3[n], n);
              t4.splice(i + 1, 0, e3);
            } else t4.push(e3);
          };
        }, 543: (t3, e2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.ControlChange = e2.controlChangeIds = e2.controlChangeNames = void 0, e2.controlChangeNames = { 1: "modulationWheel", 2: "breath", 4: "footController", 5: "portamentoTime", 7: "volume", 8: "balance", 10: "pan", 64: "sustain", 65: "portamentoTime", 66: "sostenuto", 67: "softPedal", 68: "legatoFootswitch", 84: "portamentoControl" }, e2.controlChangeIds = Object.keys(e2.controlChangeNames).reduce((function(t4, r3) {
            return t4[e2.controlChangeNames[r3]] = r3, t4;
          }), {});
          var r2 = /* @__PURE__ */ new WeakMap(), n = /* @__PURE__ */ new WeakMap(), i = (function() {
            function t4(t5, e3) {
              r2.set(this, e3), n.set(this, t5.controllerType), this.ticks = t5.absoluteTime, this.value = t5.value;
            }
            return Object.defineProperty(t4.prototype, "number", { get: function() {
              return n.get(this);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "name", { get: function() {
              return e2.controlChangeNames[this.number] ? e2.controlChangeNames[this.number] : null;
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "time", { get: function() {
              return r2.get(this).ticksToSeconds(this.ticks);
            }, set: function(t5) {
              var e3 = r2.get(this);
              this.ticks = e3.secondsToTicks(t5);
            }, enumerable: false, configurable: true }), t4.prototype.toJSON = function() {
              return { number: this.number, ticks: this.ticks, time: this.time, value: this.value };
            }, t4;
          })();
          e2.ControlChange = i;
        }, 906: (t3, e2, r2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.createControlChanges = void 0;
          var n = r2(543);
          e2.createControlChanges = function() {
            return new Proxy({}, { get: function(t4, e3) {
              return t4[e3] ? t4[e3] : n.controlChangeIds.hasOwnProperty(e3) ? t4[n.controlChangeIds[e3]] : void 0;
            }, set: function(t4, e3, r3) {
              return n.controlChangeIds.hasOwnProperty(e3) ? t4[n.controlChangeIds[e3]] = r3 : t4[e3] = r3, true;
            } });
          };
        }, 54: function(t3, e2, r2) {
          "use strict";
          var n = this && this.__spreadArray || function(t4, e3, r3) {
            if (r3 || 2 === arguments.length) for (var n2, i2 = 0, a2 = e3.length; i2 < a2; i2++) !n2 && i2 in e3 || (n2 || (n2 = Array.prototype.slice.call(e3, 0, i2)), n2[i2] = e3[i2]);
            return t4.concat(n2 || Array.prototype.slice.call(e3));
          };
          Object.defineProperty(e2, "__esModule", { value: true }), e2.encode = void 0;
          var i = r2(289), a = r2(535), o = r2(507);
          function s(t4, e3) {
            return { absoluteTime: t4.ticks, channel: e3, controllerType: t4.number, deltaTime: 0, type: "controller", value: Math.floor(127 * t4.value) };
          }
          function c(t4) {
            return { absoluteTime: 0, channel: t4.channel, deltaTime: 0, programNumber: t4.instrument.number, type: "programChange" };
          }
          e2.encode = function(t4) {
            var e3 = { header: { format: 1, numTracks: t4.tracks.length + 1, ticksPerBeat: t4.header.ppq }, tracks: n([n(n(n(n([{ absoluteTime: 0, deltaTime: 0, meta: true, text: t4.header.name, type: "trackName" }], t4.header.keySignatures.map((function(t5) {
              return (function(t6) {
                var e4 = a.keySignatureKeys.indexOf(t6.key);
                return { absoluteTime: t6.ticks, deltaTime: 0, key: e4 + 7, meta: true, scale: "major" === t6.scale ? 0 : 1, type: "keySignature" };
              })(t5);
            })), true), t4.header.meta.map((function(t5) {
              return { absoluteTime: (e4 = t5).ticks, deltaTime: 0, meta: true, text: e4.text, type: e4.type };
              var e4;
            })), true), t4.header.tempos.map((function(t5) {
              return (function(t6) {
                return { absoluteTime: t6.ticks, deltaTime: 0, meta: true, microsecondsPerBeat: Math.floor(6e7 / t6.bpm), type: "setTempo" };
              })(t5);
            })), true), t4.header.timeSignatures.map((function(t5) {
              return (function(t6) {
                return { absoluteTime: t6.ticks, deltaTime: 0, denominator: t6.timeSignature[1], meta: true, metronome: 24, numerator: t6.timeSignature[0], thirtyseconds: 8, type: "timeSignature" };
              })(t5);
            })), true)], t4.tracks.map((function(t5) {
              return n(n(n([(e4 = t5.name, { absoluteTime: 0, deltaTime: 0, meta: true, text: e4, type: "trackName" }), c(t5)], (function(t6) {
                return (0, o.flatten)(t6.notes.map((function(e5) {
                  return (function(t7, e6) {
                    return [{ absoluteTime: t7.ticks, channel: e6, deltaTime: 0, noteNumber: t7.midi, type: "noteOn", velocity: Math.floor(127 * t7.velocity) }, { absoluteTime: t7.ticks + t7.durationTicks, channel: e6, deltaTime: 0, noteNumber: t7.midi, type: "noteOff", velocity: Math.floor(127 * t7.noteOffVelocity) }];
                  })(e5, t6.channel);
                })));
              })(t5), true), (function(t6) {
                for (var e5 = [], r3 = 0; r3 < 127; r3++) t6.controlChanges.hasOwnProperty(r3) && t6.controlChanges[r3].forEach((function(r4) {
                  e5.push(s(r4, t6.channel));
                }));
                return e5;
              })(t5), true), (function(t6) {
                var e5 = [];
                return t6.pitchBends.forEach((function(r3) {
                  e5.push((function(t7, e6) {
                    return { absoluteTime: t7.ticks, channel: e6, deltaTime: 0, type: "pitchBend", value: t7.value };
                  })(r3, t6.channel));
                })), e5;
              })(t5), true);
              var e4;
            })), true) };
            return e3.tracks = e3.tracks.map((function(t5) {
              t5 = t5.sort((function(t6, e5) {
                return t6.absoluteTime - e5.absoluteTime;
              }));
              var e4 = 0;
              return t5.forEach((function(t6) {
                t6.deltaTime = t6.absoluteTime - e4, e4 = t6.absoluteTime, delete t6.absoluteTime;
              })), t5.push({ deltaTime: 0, meta: true, type: "endOfTrack" }), t5;
            })), new Uint8Array((0, i.writeMidi)(e3));
          };
        }, 535: (t3, e2, r2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.Header = e2.keySignatureKeys = void 0;
          var n = r2(805), i = /* @__PURE__ */ new WeakMap();
          e2.keySignatureKeys = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
          var a = (function() {
            function t4(t5) {
              var r3 = this;
              if (this.tempos = [], this.timeSignatures = [], this.keySignatures = [], this.meta = [], this.name = "", i.set(this, 480), t5) {
                i.set(this, t5.header.ticksPerBeat), t5.tracks.forEach((function(t6) {
                  t6.forEach((function(t7) {
                    t7.meta && ("timeSignature" === t7.type ? r3.timeSignatures.push({ ticks: t7.absoluteTime, timeSignature: [t7.numerator, t7.denominator] }) : "setTempo" === t7.type ? r3.tempos.push({ bpm: 6e7 / t7.microsecondsPerBeat, ticks: t7.absoluteTime }) : "keySignature" === t7.type && r3.keySignatures.push({ key: e2.keySignatureKeys[t7.key + 7], scale: 0 === t7.scale ? "major" : "minor", ticks: t7.absoluteTime }));
                  }));
                }));
                var n2 = 0;
                t5.tracks[0].forEach((function(t6) {
                  n2 += t6.deltaTime, t6.meta && ("trackName" === t6.type ? r3.name = t6.text : "text" !== t6.type && "cuePoint" !== t6.type && "marker" !== t6.type && "lyrics" !== t6.type || r3.meta.push({ text: t6.text, ticks: n2, type: t6.type }));
                })), this.update();
              }
            }
            return t4.prototype.update = function() {
              var t5 = this, e3 = 0, r3 = 0;
              this.tempos.sort((function(t6, e4) {
                return t6.ticks - e4.ticks;
              })), this.tempos.forEach((function(n2, i2) {
                var a2 = i2 > 0 ? t5.tempos[i2 - 1].bpm : t5.tempos[0].bpm, o = n2.ticks / t5.ppq - r3, s = 60 / a2 * o;
                n2.time = s + e3, e3 = n2.time, r3 += o;
              })), this.timeSignatures.sort((function(t6, e4) {
                return t6.ticks - e4.ticks;
              })), this.timeSignatures.forEach((function(e4, r4) {
                var n2 = r4 > 0 ? t5.timeSignatures[r4 - 1] : t5.timeSignatures[0], i2 = (e4.ticks - n2.ticks) / t5.ppq / n2.timeSignature[0] / (n2.timeSignature[1] / 4);
                n2.measures = n2.measures || 0, e4.measures = i2 + n2.measures;
              }));
            }, t4.prototype.ticksToSeconds = function(t5) {
              var e3 = (0, n.search)(this.tempos, t5);
              if (-1 !== e3) {
                var r3 = this.tempos[e3], i2 = r3.time, a2 = (t5 - r3.ticks) / this.ppq;
                return i2 + 60 / r3.bpm * a2;
              }
              return t5 / this.ppq * 0.5;
            }, t4.prototype.ticksToMeasures = function(t5) {
              var e3 = (0, n.search)(this.timeSignatures, t5);
              if (-1 !== e3) {
                var r3 = this.timeSignatures[e3], i2 = (t5 - r3.ticks) / this.ppq;
                return r3.measures + i2 / (r3.timeSignature[0] / r3.timeSignature[1]) / 4;
              }
              return t5 / this.ppq / 4;
            }, Object.defineProperty(t4.prototype, "ppq", { get: function() {
              return i.get(this);
            }, enumerable: false, configurable: true }), t4.prototype.secondsToTicks = function(t5) {
              var e3 = (0, n.search)(this.tempos, t5, "time");
              if (-1 !== e3) {
                var r3 = this.tempos[e3], i2 = (t5 - r3.time) / (60 / r3.bpm);
                return Math.round(r3.ticks + i2 * this.ppq);
              }
              var a2 = t5 / 0.5;
              return Math.round(a2 * this.ppq);
            }, t4.prototype.toJSON = function() {
              return { keySignatures: this.keySignatures, meta: this.meta, name: this.name, ppq: this.ppq, tempos: this.tempos.map((function(t5) {
                return { bpm: t5.bpm, ticks: t5.ticks };
              })), timeSignatures: this.timeSignatures };
            }, t4.prototype.fromJSON = function(t5) {
              this.name = t5.name, this.tempos = t5.tempos.map((function(t6) {
                return Object.assign({}, t6);
              })), this.timeSignatures = t5.timeSignatures.map((function(t6) {
                return Object.assign({}, t6);
              })), this.keySignatures = t5.keySignatures.map((function(t6) {
                return Object.assign({}, t6);
              })), this.meta = t5.meta.map((function(t6) {
                return Object.assign({}, t6);
              })), i.set(this, t5.ppq), this.update();
            }, t4.prototype.setTempo = function(t5) {
              this.tempos = [{ bpm: t5, ticks: 0 }], this.update();
            }, t4;
          })();
          e2.Header = a;
        }, 362: (t3, e2, r2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.Instrument = void 0;
          var n = r2(438), i = /* @__PURE__ */ new WeakMap(), a = (function() {
            function t4(t5, e3) {
              if (this.number = 0, i.set(this, e3), this.number = 0, t5) {
                var r3 = t5.find((function(t6) {
                  return "programChange" === t6.type;
                }));
                r3 && (this.number = r3.programNumber);
              }
            }
            return Object.defineProperty(t4.prototype, "name", { get: function() {
              return this.percussion ? n.DrumKitByPatchID[this.number] : n.instrumentByPatchID[this.number];
            }, set: function(t5) {
              var e3 = n.instrumentByPatchID.indexOf(t5);
              -1 !== e3 && (this.number = e3);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "family", { get: function() {
              return this.percussion ? "drums" : n.InstrumentFamilyByID[Math.floor(this.number / 8)];
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "percussion", { get: function() {
              return 9 === i.get(this).channel;
            }, enumerable: false, configurable: true }), t4.prototype.toJSON = function() {
              return { family: this.family, number: this.number, name: this.name };
            }, t4.prototype.fromJSON = function(t5) {
              this.number = t5.number;
            }, t4;
          })();
          e2.Instrument = a;
        }, 438: (t3, e2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.DrumKitByPatchID = e2.InstrumentFamilyByID = e2.instrumentByPatchID = void 0, e2.instrumentByPatchID = ["acoustic grand piano", "bright acoustic piano", "electric grand piano", "honky-tonk piano", "electric piano 1", "electric piano 2", "harpsichord", "clavi", "celesta", "glockenspiel", "music box", "vibraphone", "marimba", "xylophone", "tubular bells", "dulcimer", "drawbar organ", "percussive organ", "rock organ", "church organ", "reed organ", "accordion", "harmonica", "tango accordion", "acoustic guitar (nylon)", "acoustic guitar (steel)", "electric guitar (jazz)", "electric guitar (clean)", "electric guitar (muted)", "overdriven guitar", "distortion guitar", "guitar harmonics", "acoustic bass", "electric bass (finger)", "electric bass (pick)", "fretless bass", "slap bass 1", "slap bass 2", "synth bass 1", "synth bass 2", "violin", "viola", "cello", "contrabass", "tremolo strings", "pizzicato strings", "orchestral harp", "timpani", "string ensemble 1", "string ensemble 2", "synthstrings 1", "synthstrings 2", "choir aahs", "voice oohs", "synth voice", "orchestra hit", "trumpet", "trombone", "tuba", "muted trumpet", "french horn", "brass section", "synthbrass 1", "synthbrass 2", "soprano sax", "alto sax", "tenor sax", "baritone sax", "oboe", "english horn", "bassoon", "clarinet", "piccolo", "flute", "recorder", "pan flute", "blown bottle", "shakuhachi", "whistle", "ocarina", "lead 1 (square)", "lead 2 (sawtooth)", "lead 3 (calliope)", "lead 4 (chiff)", "lead 5 (charang)", "lead 6 (voice)", "lead 7 (fifths)", "lead 8 (bass + lead)", "pad 1 (new age)", "pad 2 (warm)", "pad 3 (polysynth)", "pad 4 (choir)", "pad 5 (bowed)", "pad 6 (metallic)", "pad 7 (halo)", "pad 8 (sweep)", "fx 1 (rain)", "fx 2 (soundtrack)", "fx 3 (crystal)", "fx 4 (atmosphere)", "fx 5 (brightness)", "fx 6 (goblins)", "fx 7 (echoes)", "fx 8 (sci-fi)", "sitar", "banjo", "shamisen", "koto", "kalimba", "bag pipe", "fiddle", "shanai", "tinkle bell", "agogo", "steel drums", "woodblock", "taiko drum", "melodic tom", "synth drum", "reverse cymbal", "guitar fret noise", "breath noise", "seashore", "bird tweet", "telephone ring", "helicopter", "applause", "gunshot"], e2.InstrumentFamilyByID = ["piano", "chromatic percussion", "organ", "guitar", "bass", "strings", "ensemble", "brass", "reed", "pipe", "synth lead", "synth pad", "synth effects", "world", "percussive", "sound effects"], e2.DrumKitByPatchID = { 0: "standard kit", 8: "room kit", 16: "power kit", 24: "electronic kit", 25: "tr-808 kit", 32: "jazz kit", 40: "brush kit", 48: "orchestra kit", 56: "sound fx kit" };
        }, 233: function(t3, e2, r2) {
          "use strict";
          var n = this && this.__awaiter || function(t4, e3, r3, n2) {
            return new (r3 || (r3 = Promise))((function(i2, a2) {
              function o2(t5) {
                try {
                  c2(n2.next(t5));
                } catch (t6) {
                  a2(t6);
                }
              }
              function s2(t5) {
                try {
                  c2(n2.throw(t5));
                } catch (t6) {
                  a2(t6);
                }
              }
              function c2(t5) {
                var e4;
                t5.done ? i2(t5.value) : (e4 = t5.value, e4 instanceof r3 ? e4 : new r3((function(t6) {
                  t6(e4);
                }))).then(o2, s2);
              }
              c2((n2 = n2.apply(t4, e3 || [])).next());
            }));
          }, i = this && this.__generator || function(t4, e3) {
            var r3, n2, i2, a2, o2 = { label: 0, sent: function() {
              if (1 & i2[0]) throw i2[1];
              return i2[1];
            }, trys: [], ops: [] };
            return a2 = { next: s2(0), throw: s2(1), return: s2(2) }, "function" == typeof Symbol && (a2[Symbol.iterator] = function() {
              return this;
            }), a2;
            function s2(a3) {
              return function(s3) {
                return (function(a4) {
                  if (r3) throw new TypeError("Generator is already executing.");
                  for (; o2; ) try {
                    if (r3 = 1, n2 && (i2 = 2 & a4[0] ? n2.return : a4[0] ? n2.throw || ((i2 = n2.return) && i2.call(n2), 0) : n2.next) && !(i2 = i2.call(n2, a4[1])).done) return i2;
                    switch (n2 = 0, i2 && (a4 = [2 & a4[0], i2.value]), a4[0]) {
                      case 0:
                      case 1:
                        i2 = a4;
                        break;
                      case 4:
                        return o2.label++, { value: a4[1], done: false };
                      case 5:
                        o2.label++, n2 = a4[1], a4 = [0];
                        continue;
                      case 7:
                        a4 = o2.ops.pop(), o2.trys.pop();
                        continue;
                      default:
                        if (!((i2 = (i2 = o2.trys).length > 0 && i2[i2.length - 1]) || 6 !== a4[0] && 2 !== a4[0])) {
                          o2 = 0;
                          continue;
                        }
                        if (3 === a4[0] && (!i2 || a4[1] > i2[0] && a4[1] < i2[3])) {
                          o2.label = a4[1];
                          break;
                        }
                        if (6 === a4[0] && o2.label < i2[1]) {
                          o2.label = i2[1], i2 = a4;
                          break;
                        }
                        if (i2 && o2.label < i2[2]) {
                          o2.label = i2[2], o2.ops.push(a4);
                          break;
                        }
                        i2[2] && o2.ops.pop(), o2.trys.pop();
                        continue;
                    }
                    a4 = e3.call(t4, o2);
                  } catch (t5) {
                    a4 = [6, t5], n2 = 0;
                  } finally {
                    r3 = i2 = 0;
                  }
                  if (5 & a4[0]) throw a4[1];
                  return { value: a4[0] ? a4[1] : void 0, done: true };
                })([a3, s3]);
              };
            }
          };
          Object.defineProperty(e2, "__esModule", { value: true }), e2.Header = e2.Track = e2.Midi = void 0;
          var a = r2(289), o = r2(535), s = r2(334), c = r2(54), u = (function() {
            function t4(t5) {
              var e3 = this, r3 = null;
              if (t5) {
                var n2 = t5 instanceof ArrayBuffer ? new Uint8Array(t5) : t5;
                (r3 = (0, a.parseMidi)(n2)).tracks.forEach((function(t6) {
                  var e4 = 0;
                  t6.forEach((function(t7) {
                    e4 += t7.deltaTime, t7.absoluteTime = e4;
                  }));
                })), r3.tracks = (function(t6) {
                  for (var e4 = [], r4 = 0; r4 < t6.length; r4++) for (var n3 = e4.length, i2 = /* @__PURE__ */ new Map(), a2 = Array(16).fill(0), o2 = 0, s2 = t6[r4]; o2 < s2.length; o2++) {
                    var c2 = s2[o2], u2 = n3, h2 = c2.channel;
                    if (void 0 !== h2) {
                      "programChange" === c2.type && (a2[h2] = c2.programNumber);
                      var f2 = a2[h2], p = "".concat(f2, " ").concat(h2);
                      i2.has(p) ? u2 = i2.get(p) : (u2 = n3 + i2.size, i2.set(p, u2));
                    }
                    e4[u2] || e4.push([]), e4[u2].push(c2);
                  }
                  return e4;
                })(r3.tracks);
              }
              this.header = new o.Header(r3), this.tracks = [], t5 && (this.tracks = r3.tracks.map((function(t6) {
                return new s.Track(t6, e3.header);
              })), 1 === r3.header.format && 0 === this.tracks[0].duration && this.tracks.shift());
            }
            return t4.fromUrl = function(e3) {
              return n(this, void 0, void 0, (function() {
                var r3;
                return i(this, (function(n2) {
                  switch (n2.label) {
                    case 0:
                      return [4, fetch(e3)];
                    case 1:
                      return (r3 = n2.sent()).ok ? [4, r3.arrayBuffer()] : [3, 3];
                    case 2:
                      return [2, new t4(n2.sent())];
                    case 3:
                      throw new Error("Could not load '".concat(e3, "'"));
                  }
                }));
              }));
            }, Object.defineProperty(t4.prototype, "name", { get: function() {
              return this.header.name;
            }, set: function(t5) {
              this.header.name = t5;
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "duration", { get: function() {
              var t5 = this.tracks.map((function(t6) {
                return t6.duration;
              }));
              return Math.max.apply(Math, t5);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "durationTicks", { get: function() {
              var t5 = this.tracks.map((function(t6) {
                return t6.durationTicks;
              }));
              return Math.max.apply(Math, t5);
            }, enumerable: false, configurable: true }), t4.prototype.addTrack = function() {
              var t5 = new s.Track(void 0, this.header);
              return this.tracks.push(t5), t5;
            }, t4.prototype.toArray = function() {
              return (0, c.encode)(this);
            }, t4.prototype.toJSON = function() {
              return { header: this.header.toJSON(), tracks: this.tracks.map((function(t5) {
                return t5.toJSON();
              })) };
            }, t4.prototype.fromJSON = function(t5) {
              var e3 = this;
              this.header = new o.Header(), this.header.fromJSON(t5.header), this.tracks = t5.tracks.map((function(t6) {
                var r3 = new s.Track(void 0, e3.header);
                return r3.fromJSON(t6), r3;
              }));
            }, t4.prototype.clone = function() {
              var e3 = new t4();
              return e3.fromJSON(this.toJSON()), e3;
            }, t4;
          })();
          e2.Midi = u;
          var h = r2(334);
          Object.defineProperty(e2, "Track", { enumerable: true, get: function() {
            return h.Track;
          } });
          var f = r2(535);
          Object.defineProperty(e2, "Header", { enumerable: true, get: function() {
            return f.Header;
          } });
        }, 518: (t3, e2) => {
          "use strict";
          function r2(t4) {
            return ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][t4 % 12];
          }
          Object.defineProperty(e2, "__esModule", { value: true }), e2.Note = void 0;
          var n, i, a = (n = /^([a-g]{1}(?:b|#|x|bb)?)(-?[0-9]+)/i, i = { cbb: -2, cb: -1, c: 0, "c#": 1, cx: 2, dbb: 0, db: 1, d: 2, "d#": 3, dx: 4, ebb: 2, eb: 3, e: 4, "e#": 5, ex: 6, fbb: 3, fb: 4, f: 5, "f#": 6, fx: 7, gbb: 5, gb: 6, g: 7, "g#": 8, gx: 9, abb: 7, ab: 8, a: 9, "a#": 10, ax: 11, bbb: 9, bb: 10, b: 11, "b#": 12, bx: 13 }, function(t4) {
            var e3 = n.exec(t4), r3 = e3[1], a2 = e3[2];
            return i[r3.toLowerCase()] + 12 * (parseInt(a2, 10) + 1);
          }), o = /* @__PURE__ */ new WeakMap(), s = (function() {
            function t4(t5, e3, r3) {
              o.set(this, r3), this.midi = t5.midi, this.velocity = t5.velocity, this.noteOffVelocity = e3.velocity, this.ticks = t5.ticks, this.durationTicks = e3.ticks - t5.ticks;
            }
            return Object.defineProperty(t4.prototype, "name", { get: function() {
              return t5 = this.midi, e3 = Math.floor(t5 / 12) - 1, r2(t5) + e3.toString();
              var t5, e3;
            }, set: function(t5) {
              this.midi = a(t5);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "octave", { get: function() {
              return Math.floor(this.midi / 12) - 1;
            }, set: function(t5) {
              var e3 = t5 - this.octave;
              this.midi += 12 * e3;
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "pitch", { get: function() {
              return r2(this.midi);
            }, set: function(t5) {
              this.midi = 12 * (this.octave + 1) + ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].indexOf(t5);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "duration", { get: function() {
              var t5 = o.get(this);
              return t5.ticksToSeconds(this.ticks + this.durationTicks) - t5.ticksToSeconds(this.ticks);
            }, set: function(t5) {
              var e3 = o.get(this).secondsToTicks(this.time + t5);
              this.durationTicks = e3 - this.ticks;
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "time", { get: function() {
              return o.get(this).ticksToSeconds(this.ticks);
            }, set: function(t5) {
              var e3 = o.get(this);
              this.ticks = e3.secondsToTicks(t5);
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "bars", { get: function() {
              return o.get(this).ticksToMeasures(this.ticks);
            }, enumerable: false, configurable: true }), t4.prototype.toJSON = function() {
              return { duration: this.duration, durationTicks: this.durationTicks, midi: this.midi, name: this.name, ticks: this.ticks, time: this.time, velocity: this.velocity };
            }, t4;
          })();
          e2.Note = s;
        }, 882: (t3, e2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.PitchBend = void 0;
          var r2 = /* @__PURE__ */ new WeakMap(), n = (function() {
            function t4(t5, e3) {
              r2.set(this, e3), this.ticks = t5.absoluteTime, this.value = t5.value;
            }
            return Object.defineProperty(t4.prototype, "time", { get: function() {
              return r2.get(this).ticksToSeconds(this.ticks);
            }, set: function(t5) {
              var e3 = r2.get(this);
              this.ticks = e3.secondsToTicks(t5);
            }, enumerable: false, configurable: true }), t4.prototype.toJSON = function() {
              return { ticks: this.ticks, time: this.time, value: this.value };
            }, t4;
          })();
          e2.PitchBend = n;
        }, 334: (t3, e2, r2) => {
          "use strict";
          Object.defineProperty(e2, "__esModule", { value: true }), e2.Track = void 0;
          var n = r2(805), i = r2(543), a = r2(906), o = r2(882), s = r2(362), c = r2(518), u = /* @__PURE__ */ new WeakMap(), h = (function() {
            function t4(t5, e3) {
              var r3 = this;
              if (this.name = "", this.notes = [], this.controlChanges = (0, a.createControlChanges)(), this.pitchBends = [], u.set(this, e3), t5) {
                var n2 = t5.find((function(t6) {
                  return "trackName" === t6.type;
                }));
                this.name = n2 ? n2.text : "";
              }
              if (this.instrument = new s.Instrument(t5, this), this.channel = 0, t5) {
                for (var i2 = t5.filter((function(t6) {
                  return "noteOn" === t6.type;
                })), o2 = t5.filter((function(t6) {
                  return "noteOff" === t6.type;
                })), c2 = function() {
                  var t6 = i2.shift();
                  h2.channel = t6.channel;
                  var e4 = o2.findIndex((function(e5) {
                    return e5.noteNumber === t6.noteNumber && e5.absoluteTime >= t6.absoluteTime;
                  }));
                  if (-1 !== e4) {
                    var r4 = o2.splice(e4, 1)[0];
                    h2.addNote({ durationTicks: r4.absoluteTime - t6.absoluteTime, midi: t6.noteNumber, noteOffVelocity: r4.velocity / 127, ticks: t6.absoluteTime, velocity: t6.velocity / 127 });
                  }
                }, h2 = this; i2.length; ) c2();
                t5.filter((function(t6) {
                  return "controller" === t6.type;
                })).forEach((function(t6) {
                  r3.addCC({ number: t6.controllerType, ticks: t6.absoluteTime, value: t6.value / 127 });
                })), t5.filter((function(t6) {
                  return "pitchBend" === t6.type;
                })).forEach((function(t6) {
                  r3.addPitchBend({ ticks: t6.absoluteTime, value: t6.value / Math.pow(2, 13) });
                }));
                var f = t5.find((function(t6) {
                  return "endOfTrack" === t6.type;
                }));
                this.endOfTrackTicks = void 0 !== f ? f.absoluteTime : void 0;
              }
            }
            return t4.prototype.addNote = function(t5) {
              var e3 = u.get(this), r3 = new c.Note({ midi: 0, ticks: 0, velocity: 1 }, { ticks: 0, velocity: 0 }, e3);
              return Object.assign(r3, t5), (0, n.insert)(this.notes, r3, "ticks"), this;
            }, t4.prototype.addCC = function(t5) {
              var e3 = u.get(this), r3 = new i.ControlChange({ controllerType: t5.number }, e3);
              return delete t5.number, Object.assign(r3, t5), Array.isArray(this.controlChanges[r3.number]) || (this.controlChanges[r3.number] = []), (0, n.insert)(this.controlChanges[r3.number], r3, "ticks"), this;
            }, t4.prototype.addPitchBend = function(t5) {
              var e3 = u.get(this), r3 = new o.PitchBend({}, e3);
              return Object.assign(r3, t5), (0, n.insert)(this.pitchBends, r3, "ticks"), this;
            }, Object.defineProperty(t4.prototype, "duration", { get: function() {
              if (!this.notes.length) return 0;
              for (var t5 = this.notes[this.notes.length - 1].time + this.notes[this.notes.length - 1].duration, e3 = 0; e3 < this.notes.length - 1; e3++) {
                var r3 = this.notes[e3].time + this.notes[e3].duration;
                t5 < r3 && (t5 = r3);
              }
              return t5;
            }, enumerable: false, configurable: true }), Object.defineProperty(t4.prototype, "durationTicks", { get: function() {
              if (!this.notes.length) return 0;
              for (var t5 = this.notes[this.notes.length - 1].ticks + this.notes[this.notes.length - 1].durationTicks, e3 = 0; e3 < this.notes.length - 1; e3++) {
                var r3 = this.notes[e3].ticks + this.notes[e3].durationTicks;
                t5 < r3 && (t5 = r3);
              }
              return t5;
            }, enumerable: false, configurable: true }), t4.prototype.fromJSON = function(t5) {
              var e3 = this;
              for (var r3 in this.name = t5.name, this.channel = t5.channel, this.instrument = new s.Instrument(void 0, this), this.instrument.fromJSON(t5.instrument), void 0 !== t5.endOfTrackTicks && (this.endOfTrackTicks = t5.endOfTrackTicks), t5.controlChanges) t5.controlChanges[r3] && t5.controlChanges[r3].forEach((function(t6) {
                e3.addCC({ number: t6.number, ticks: t6.ticks, value: t6.value });
              }));
              t5.notes.forEach((function(t6) {
                e3.addNote({ durationTicks: t6.durationTicks, midi: t6.midi, ticks: t6.ticks, velocity: t6.velocity });
              }));
            }, t4.prototype.toJSON = function() {
              for (var t5 = {}, e3 = 0; e3 < 127; e3++) this.controlChanges.hasOwnProperty(e3) && (t5[e3] = this.controlChanges[e3].map((function(t6) {
                return t6.toJSON();
              })));
              var r3 = { channel: this.channel, controlChanges: t5, pitchBends: this.pitchBends.map((function(t6) {
                return t6.toJSON();
              })), instrument: this.instrument.toJSON(), name: this.name, notes: this.notes.map((function(t6) {
                return t6.toJSON();
              })) };
              return void 0 !== this.endOfTrackTicks && (r3.endOfTrackTicks = this.endOfTrackTicks), r3;
            }, t4;
          })();
          e2.Track = h;
        } }, e = {};
        function r(n) {
          var i = e[n];
          if (void 0 !== i) return i.exports;
          var a = e[n] = { exports: {} };
          return t2[n].call(a.exports, a, a.exports, r), a.exports;
        }
        return r.d = (t3, e2) => {
          for (var n in e2) r.o(e2, n) && !r.o(t3, n) && Object.defineProperty(t3, n, { enumerable: true, get: e2[n] });
        }, r.o = (t3, e2) => Object.prototype.hasOwnProperty.call(t3, e2), r.r = (t3) => {
          "undefined" != typeof Symbol && Symbol.toStringTag && Object.defineProperty(t3, Symbol.toStringTag, { value: "Module" }), Object.defineProperty(t3, "__esModule", { value: true });
        }, r(233);
      })();
    }));
  }
});

// feedback-024-runtime-entry.mjs
var feedback_024_runtime_entry_exports = {};
__export(feedback_024_runtime_entry_exports, {
  COMPOSITION_GROUPS: () => COMPOSITION_GROUPS,
  COMPOSITION_TOOLS: () => COMPOSITION_TOOLS,
  HARMONY_GROUPS: () => HARMONY_GROUPS,
  HARMONY_TOOLS: () => HARMONY_TOOLS,
  Midi: () => import_midi.Midi,
  arrangeScore: () => arrangeScore,
  createPartsWorkspace: () => createPartsWorkspace,
  expandTempoMap: () => expandTempoMap,
  instrumentDefinition: () => instrumentDefinition,
  parseHarmonyChord: () => parseHarmonyChord,
  parseMidi: () => parseMidi,
  parseMusicXml: () => parseMusicXml,
  parseProject: () => parseProject,
  performedScoreTiming: () => performedScoreTiming,
  planPractice: () => planPractice,
  practicePosition: () => practicePosition,
  projectBytes: () => projectBytes,
  scaleFamily: () => scaleFamily,
  scoreTempoPoints: () => scoreTempoPoints,
  standalonePartProject: () => standalonePartProject,
  tempoAt: () => tempoAt,
  tempoBeatAtSeconds: () => tempoBeatAtSeconds,
  tempoSeconds: () => tempoSeconds,
  verifyScore: () => verifyScore
});
module.exports = __toCommonJS(feedback_024_runtime_entry_exports);

// src/core/music-model.ts
var meters = [1, 2, 4, 8, 16, 32, 64, 128];
var maxMeasures = 1500;
var maxParts = 128;
var maxBeat = 5e4;
function isDataRecord(value2) {
  return typeof value2 === "object" && value2 !== null && !Array.isArray(value2);
}
function finite(value2, min, max) {
  return typeof value2 === "number" && Number.isFinite(value2) && value2 >= min && value2 <= max;
}
function integer(value2, min, max) {
  return finite(value2, min, max) && Number.isInteger(value2);
}
function text(value2) {
  return typeof value2 === "string" && value2.length <= 1e3;
}
function validateMeasureGridShape(values) {
  const error2 = "De bron bevat een ongeldige maatindeling.";
  if (!Array.isArray(values) || !values.length || values.length > maxMeasures) throw new Error(error2);
  let end = 0;
  for (const bar of values) {
    if (!isDataRecord(bar) || !finite(bar.start, 0, maxBeat) || !finite(bar.length, 0.01, 256) || !integer(bar.numerator, 1, 64) || !integer(bar.denominator, 1, 128) || !meters.includes(bar.denominator) || !validAuthoredRhythm(bar) || Math.abs(bar.start - end) >= 1e-7) {
      throw new Error(error2);
    }
    end = bar.start + bar.length;
  }
}
function validAuthoredRhythm(bar) {
  if (bar.rhythmDraft !== void 0 && typeof bar.rhythmDraft !== "boolean") return false;
  if (bar.rhythmDraftParts !== void 0 && !arrayOf(bar.rhythmDraftParts, text)) return false;
  if (bar.rhythmRests === void 0) return true;
  return Array.isArray(bar.rhythmRests) && bar.rhythmRests.every(
    (rest) => isDataRecord(rest) && finite(rest.offset, 0, 256) && finite(rest.duration, 1e-7, 256) && (rest.partId === void 0 || text(rest.partId)) && (rest.staff === void 0 || integer(rest.staff, 1, 8)) && (rest.voice === void 0 || text(rest.voice) && rest.voice.length <= 32)
  );
}
function validNote(value2) {
  return isDataRecord(value2) && finite(value2.beat, 0, maxBeat) && finite(value2.duration, 1e-5, 5e3) && integer(value2.midi, 0, 127);
}
function validChord(value2) {
  return isDataRecord(value2) && finite(value2.beat, 0, maxBeat) && text(value2.symbol) && (value2.printedSourceChange === void 0 || typeof value2.printedSourceChange === "boolean");
}
function validTempoMark(value2) {
  return isDataRecord(value2) && finite(value2.beat, 0, maxBeat) && finite(value2.bpm, 15, 1e3) && (!Object.hasOwn(value2, "transition") || value2.transition === "step" || value2.transition === "linear") && (!Object.hasOwn(value2, "beforeBpm") || value2.transition === "linear" && finite(value2.beforeBpm, 15, 1e3));
}
function arrayOf(value2, test) {
  if (!Array.isArray(value2)) return false;
  for (const item of value2) {
    if (!test(item)) return false;
  }
  return true;
}
function validInstrumentTypeId(value2) {
  return value2 === void 0 || typeof value2 === "string" && /^[a-z0-9][a-z0-9:-]{0,80}$/.test(value2);
}
function validatePartShape(input, ids, boundary) {
  if (!isDataRecord(input) || !text(input.id) || ids.has(input.id) || !text(input.name) || !Array.isArray(input.notes) || !Array.isArray(input.chords)) {
    throw new Error("De bron bevat een ongeldige partij.");
  }
  if (boundary === "project" && (input.notes.length > 9e4 || input.chords.length > 25e3)) {
    throw new Error("De bron bevat een ongeldige partij.");
  }
  ids.add(input.id);
  if (!arrayOf(input.notes, validNote) || !arrayOf(input.chords, validChord)) {
    throw new Error("De bron bevat ongeldige noten of akkoorden.");
  }
  if (Object.hasOwn(input, "composed") && typeof input.composed !== "boolean") {
    throw new Error("De compositie bevat een ongeldige stem of stokrichting.");
  }
  if (input.sourceId !== void 0 && !text(input.sourceId)) {
    throw new Error("De bronverwijzing van een partij ontbreekt.");
  }
  if (!validInstrumentTypeId(input.instrumentType)) {
    throw new Error("Het instrumenttype van de partij is ongeldig.");
  }
  if (input.measures != null) validateMeasureGridShape(input.measures);
  if (Object.hasOwn(input, "tempoMap") && !arrayOf(input.tempoMap, validTempoMark)) {
    throw new Error("De tempogegevens van de partij zijn ongeldig.");
  }
}
function validateImportBudget(parts) {
  if (!parts.some((part) => part.notes.length || part.chords.length || part.composed === true)) {
    throw new Error("Er zijn geen leesbare noten of akkoorden gevonden.");
  }
  if (parts.reduce((sum, part) => sum + part.notes.length + part.chords.length, 0) > 5e4) {
    throw new Error("Gebruik maximaal 128 partijen en 50.000 noten of akkoorden per bestand.");
  }
}
function validateScoreMetadataShape(input) {
  if (Object.hasOwn(input, "warnings") && (!arrayOf(input.warnings, text) || input.warnings.length > 1e3)) {
    throw new Error("De bron bevat ongeldige meldingen.");
  }
  if (input.tempoMap != null && (!arrayOf(input.tempoMap, validTempoMark) || input.tempoMap.length > 1e4)) {
    throw new Error("De bron bevat ongeldige tempogegevens.");
  }
}
function validateScoreShape(input, boundary = "project") {
  const unsupported = "De bron bevat geen ondersteunde partituur.";
  if (!isDataRecord(input) || !text(input.title) || !finite(input.tempo, 15, 1e3) || !Array.isArray(input.measures) || !Array.isArray(input.parts)) {
    throw new Error(unsupported);
  }
  if (boundary === "project" && (!input.parts.length || !input.measures.length || input.measures.length > maxMeasures)) {
    throw new Error(unsupported);
  }
  if (input.parts.length > maxParts) {
    throw new Error(
      boundary === "import" ? "Gebruik maximaal 128 partijen en 50.000 noten of akkoorden per bestand." : unsupported
    );
  }
  const ids = /* @__PURE__ */ new Set();
  const parts = [];
  for (const part of input.parts) {
    validatePartShape(part, ids, boundary);
    parts.push(part);
  }
  if (boundary === "import") validateImportBudget(parts);
  validateMeasureGridShape(input.measures);
  validateScoreMetadataShape(input);
}
function validatedImportScore(input) {
  validateScoreShape(input, "import");
  return input;
}

// src/core/project-boundary.ts
function readOptional(value2, field, predicate, error2) {
  if (!Object.hasOwn(value2, field)) return void 0;
  const input = value2[field];
  if (!predicate(input)) throw new Error(error2);
  return input;
}
function text2(value2) {
  return typeof value2 === "string" && value2.length <= 1e3;
}
function validDocument(value2) {
  if (!isDataRecord(value2) || !text2(value2.name) || typeof value2.base64 !== "string") return false;
  const bytes = value2.base64;
  if (!bytes.length || bytes.length > 28 * 1024 * 1024 || bytes.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(bytes))
    return false;
  const padding = bytes.endsWith("==") ? 2 : bytes.endsWith("=") ? 1 : 0;
  if (bytes.length / 4 * 3 - padding > 20 * 1024 * 1024) return false;
  if (Object.hasOwn(value2, "sha256") && (typeof value2.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value2.sha256)))
    return false;
  return !Object.hasOwn(value2, "mime") || text2(value2.mime);
}
function readDocuments(value2) {
  const hasDocuments = Object.hasOwn(value2, "documents");
  if (!hasDocuments) return void 0;
  const documents = value2.documents;
  if (!isDataRecord(documents) || Object.keys(documents).length > 128) {
    throw new Error("De bronverzameling is ongeldig.");
  }
  const entries = [];
  for (const [id, document2] of Object.entries(documents)) {
    if (!id || id.length > 180 || !validDocument(document2)) {
      throw new Error("Een opgeslagen bronbestand is ongeldig.");
    }
    entries.push([id, document2]);
  }
  return Object.fromEntries(entries);
}
function validPartState(state, measureCount, validation) {
  if (!isDataRecord(state)) return false;
  if (Object.hasOwn(state, "settings") && (!isDataRecord(state.settings) || !validation.settingsAreValid(state.settings, measureCount)))
    return false;
  return !Object.hasOwn(state, "practice") || isDataRecord(state.practice) && validation.practiceIsValid(state.practice);
}
function readPartStates(value2, score, validation) {
  if (!Object.hasOwn(value2, "partStates")) return void 0;
  const error2 = "De partijinstellingen zijn ongeldig.";
  const states = value2.partStates;
  if (!isDataRecord(states) || Object.keys(states).length > 128) throw new Error(error2);
  const entries = [];
  for (const [id, state] of Object.entries(states)) {
    const part = score.parts.find((part2) => part2.id === id);
    if (!part || !validPartState(state, (part.measures ?? score.measures).length, validation)) {
      throw new Error(error2);
    }
    entries.push([id, state]);
  }
  return Object.fromEntries(entries);
}
function selectedPart(partId, parts) {
  const selected = parts.find((part) => part.id === partId);
  if (!selected || !(selected.notes.length || selected.chords.length || selected.composed === true)) {
    throw new Error("De gekozen partij ontbreekt in het project.");
  }
  return selected;
}
function readProjectRecord(value2, validation) {
  if (!isDataRecord(value2) || value2.kind !== "guitarist-companion" || value2.version !== 1) {
    throw new Error("Dit is geen ondersteund Guitarist Companion-project.");
  }
  const score = validation.verifyScore(value2.score);
  const selected = selectedPart(value2.partId, score.parts);
  const measureCount = (selected.measures ?? score.measures).length;
  const settings = readOptional(
    value2,
    "settings",
    (input) => isDataRecord(input) && validation.settingsAreValid(input, measureCount),
    "De projectinstellingen zijn ongeldig."
  ) ?? {};
  const practice = readOptional(
    value2,
    "practice",
    (input) => isDataRecord(input) && validation.practiceIsValid(input),
    "De oefeninstellingen zijn ongeldig."
  );
  const partStates = readPartStates(value2, score, validation);
  const documents = readDocuments(value2);
  for (const part of score.parts) {
    if (part.sourceId !== void 0 && (!documents || !Object.hasOwn(documents, part.sourceId))) {
      throw new Error("De bronverwijzing van een partij ontbreekt.");
    }
  }
  return {
    ...value2,
    kind: value2.kind,
    version: value2.version,
    score,
    partId: selected.id,
    settings,
    ...practice === void 0 ? {} : { practice },
    ...partStates === void 0 ? {} : { partStates },
    ...documents === void 0 ? {} : { documents }
  };
}
function readProjectBytes(bytes, validation) {
  let value2;
  try {
    value2 = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("Dit projectbestand kan niet worden gelezen.");
  }
  return readProjectRecord(value2, validation);
}

// src/navigation.mjs
var NAVIGATION_MODES = ["fine", "coda", "end"];
var MAX_PERFORMANCE_MEASURES = 1e4;
function validateFineOffset(bar) {
  if (!Object.hasOwn(bar, "fineOffset")) return;
  if (bar.fine !== true || !Number.isFinite(bar.length) || !Number.isFinite(bar.fineOffset) || bar.fineOffset <= 0 || bar.fineOffset > bar.length) {
    throw new Error("Plaats Fine na meer dan nul kwarttellen en binnen de maat.");
  }
}
function validatePerformanceOrder(order, measureCount) {
  if (!Array.isArray(order) || !order.length || order.length > MAX_PERFORMANCE_MEASURES || !Number.isInteger(measureCount) || measureCount < 1 || order.some((number2) => !Number.isInteger(number2) || number2 < 1 || number2 > measureCount)) {
    throw new Error("De expliciete uitvoeringsroute moet 1\u201310.000 bezoeken aan bestaande bronmaten bevatten.");
  }
  return order;
}
function navigationCommand(bar) {
  if (bar?.daCapo) return { kind: "daCapo", mode: bar.daCapo };
  if (bar?.dalSegno) return { kind: "dalSegno", mode: bar.dalSegno };
  return null;
}
function parseNavigationWords(text4) {
  const words = String(text4 ?? "").trim();
  const match = /^(?:(D\s*\.?\s*C\s*\.?)|(D\s*\.?\s*S\s*\.?)|(Da\s+Capo)|(Dal\s+Segno))(?:\s+(?:al|to)\s+(Fine|Coda))?\s*[.!]?$/i.exec(words);
  if (!match) return null;
  return { kind: match[1] || match[3] ? "daCapo" : "dalSegno", mode: match[5]?.toLowerCase() ?? "end" };
}

// src/beam-metadata.mjs
var BEAM_TYPES = ["begin", "continue", "end", "forward hook", "backward hook"];
function validateBeamMetadata(beams) {
  if (!Array.isArray(beams) || beams.length > 8 || beams.some((beam) => !beam || Array.isArray(beam) || !Number.isInteger(beam.number) || beam.number < 1 || beam.number > 8 || !BEAM_TYPES.includes(beam.type)) || new Set(beams.map((beam) => beam.number)).size !== beams.length) {
    throw new Error("De bron bevat een ongeldige balkgroepering voor een noot.");
  }
  return beams;
}

// src/phrase-data.mjs
var MAX_SLUR_NUMBER = 16;
function validSlurMark(mark2) {
  return Boolean(mark2) && Number.isInteger(mark2.number) && mark2.number >= 1 && mark2.number <= MAX_SLUR_NUMBER && (mark2.type === "start" || mark2.type === "stop");
}
function validatePhraseData(note, measureCount = 1500) {
  if (Object.hasOwn(note, "playbackMuted") && typeof note.playbackMuted !== "boolean") throw new Error("De bron bevat een ongeldige speelstatus voor een referentienoot.");
  if (Object.hasOwn(note, "omitOnFinalPass") && typeof note.omitOnFinalPass !== "boolean") throw new Error("De bron bevat een ongeldige speelstatus voor de laatste herhaling.");
  if (Object.hasOwn(note, "slurs") && (!Array.isArray(note.slurs) || note.slurs.length > 2 * MAX_SLUR_NUMBER || note.slurs.some((mark2) => !validSlurMark(mark2)) || new Set(note.slurs.map((mark2) => `${mark2.number}:${mark2.type}`)).size !== note.slurs.length)) throw new Error("De bron bevat een ongeldige fraseringsboog.");
  if (Object.hasOwn(note, "openTieStart") && typeof note.openTieStart !== "boolean") throw new Error("De bron bevat een ongeldige open bindboog.");
  if (Object.hasOwn(note, "repeatTieTo") && (!Number.isInteger(note.repeatTieTo) || note.repeatTieTo < 1 || note.repeatTieTo > measureCount)) throw new Error("Het herhalingsdoel van een bindboog moet een bestaande bronmaat zijn.");
  return note;
}

// src/ending-data.mjs
var validEndingText = (value2) => typeof value2 === "string" && value2.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value2);
function validateEndingText(measure2) {
  if (Object.hasOwn(measure2, "endingText") && !validEndingText(measure2.endingText))
    throw new Error("De tekst van een alternatief einde moet uit maximaal 120 gewone tekens bestaan.");
  return measure2;
}
var endingNumbers = (measure2) => (Array.isArray(measure2?.volta) ? measure2.volta : [measure2?.volta]).filter((number2) => Number.isInteger(number2) && number2 > 0 && number2 <= 16).sort((a, b) => a - b);
function endingKey(measure2) {
  const numbers = endingNumbers(measure2);
  if (numbers.length) return `number:${numbers.join(",")}`;
  return measure2 && Object.hasOwn(measure2, "endingText") ? `text:${measure2.endingText}` : null;
}
var hasEnding = (measure2) => endingKey(measure2) !== null;

// src/harmony-preferences.mjs
var preferenceFields = Object.freeze(["family", "inversions", "neckPosition"]);
var preferenceDefaults = Object.freeze({ family: "auto", inversions: false, neckPosition: "auto" });
var EPS = 1e-7;
var hasValue = (row, field) => row?.[field] !== void 0 && row[field] !== null && row[field] !== "";
var matches = (row, beat2) => Number.isFinite(beat2) && row.startBeat <= beat2 + EPS && row.endBeat >= beat2 - EPS;
function basePreferences(settings) {
  const result = { ...preferenceDefaults };
  for (const field of preferenceFields) if (hasValue(settings, field)) result[field] = settings[field];
  return result;
}
function localRows(chordOrOverride, overrides) {
  return Number.isFinite(chordOrOverride?.beat) ? overrides.filter((row) => matches(row, chordOrOverride.beat)) : [chordOrOverride ?? {}];
}
function resolved(settings, chordOrOverride, overrides) {
  const base = basePreferences(settings), values = { ...base }, inherited = Object.fromEntries(preferenceFields.map((field) => [field, true]));
  for (const row of localRows(chordOrOverride, overrides)) for (const field of preferenceFields) {
    if (row.inherit?.includes(field)) {
      values[field] = base[field];
      inherited[field] = true;
    } else if (hasValue(row, field)) {
      values[field] = row[field];
      inherited[field] = false;
    }
  }
  return { values, inherited };
}
function effectiveChordPreferences(settings = {}, chordOrOverride, overrides = settings.harmonyOverrides ?? []) {
  return resolved(settings, chordOrOverride, overrides).values;
}

// src/harmony-contexts.mjs
var pitch = (value2) => value2 === null || Number.isInteger(value2) && value2 >= 0 && value2 <= 127;
var voicingTypes = ["any", "close", "spread", "drop2", "drop3"];
var owns = (row, key2, test) => !Object.hasOwn(row, key2) || test(row[key2]);
function validHarmonyContexts(value2) {
  return Array.isArray(value2) && value2.length <= 5e3 && new Set(value2.map((row) => row?.beat)).size === value2.length && value2.every((row) => row && typeof row === "object" && !Array.isArray(row) && Number.isFinite(row.beat) && row.beat >= 0 && row.beat <= 5e4 && typeof row.symbol === "string" && row.symbol.length > 0 && row.symbol.length <= 1e3 && owns(row, "externalBass", pitch) && owns(row, "melody", pitch) && ["rootless", "strictTones", "exact"].every((key2) => owns(row, key2, (value3) => typeof value3 === "boolean")) && owns(row, "voicingType", (value3) => voicingTypes.includes(value3)) && owns(row, "genre", (value3) => typeof value3 === "string" && value3.length <= 80));
}

// src/strumming.mjs
var EPS2 = 1e-7;
var ALLOWED_DIVISIONS = [1, 2, 3, 4, 6, 8];
var MAX_CELLS = 256;
var pitchClass = (midi) => (midi % 12 + 12) % 12;
var STRUM_DIVISIONS = Object.freeze([
  [1, "Kwarten"],
  [2, "Achtsten"],
  [3, "Achtste triolen"],
  [4, "Zestienden"],
  [6, "Zestiende triolen"],
  [8, "Twee\xEBndertigsten"]
]);
var STRUM_STROKES = Object.freeze({
  down: { glyph: "\u2193", label: "Neerslag", technique: "brush-down" },
  up: { glyph: "\u2191", label: "Opslag", technique: "brush-up" },
  rest: { glyph: "R", label: "Rust \xB7 stopt het akkoord" },
  mute: { glyph: "X", label: "Aanslag op alle gedempte snaren", technique: "dead-note" },
  "palm-down": { glyph: "P\u2193", label: "Palm mute \xB7 neerslag", technique: "brush-down" },
  "palm-up": { glyph: "P\u2191", label: "Palm mute \xB7 opslag", technique: "brush-up" },
  bass: { glyph: "B", label: "Basnoot van de greep", technique: "fingerstyle" },
  "bass-fifth": { glyph: "B\u2075", label: "Wisselbas \xB7 kwint van de grondtoon", technique: "fingerstyle" },
  "roll-down": { glyph: "\u21A7", label: "Arpeggio van lage naar hoge snaren", technique: "arpeggio-up" },
  "roll-up": { glyph: "\u21A5", label: "Arpeggio van hoge naar lage snaren", technique: "arpeggio-down" },
  hold: { glyph: "\u2014", label: "Doorgaan zonder nieuwe aanslag" }
});
function rhythmSymbol(value2) {
  const symbol = String(value2 ?? "").trim().toUpperCase();
  if (symbol === "X") return "mute";
  if (/^(?:R|N\.?\s*C\.?|-)$/.test(symbol)) return "rest";
  return null;
}
function validBassStrings(strings) {
  return Array.isArray(strings) && strings.length >= 1 && strings.length <= 6 && new Set(strings).size === strings.length && strings.every((string) => Number.isInteger(string) && string >= 1 && string <= 6);
}
var accentable = (stroke) => !["rest", "hold"].includes(stroke);
var strumCell = (stroke, accent = false) => ({ stroke, ...accent && accentable(stroke) ? { accent: true } : {} });
function validStrumming(pattern) {
  return pattern !== null && typeof pattern === "object" && !Array.isArray(pattern) && ALLOWED_DIVISIONS.includes(pattern.division) && Array.isArray(pattern.cells) && pattern.cells.length >= 1 && pattern.cells.length <= MAX_CELLS && (!Object.hasOwn(pattern, "bassStrings") || validBassStrings(pattern.bassStrings)) && pattern.cells.every((cell) => cell !== null && typeof cell === "object" && !Array.isArray(cell) && Object.hasOwn(STRUM_STROKES, cell.stroke) && (!Object.hasOwn(cell, "accent") || typeof cell.accent === "boolean" && accentable(cell.stroke)));
}
function strumCellCount(duration, division) {
  if (!ALLOWED_DIVISIONS.includes(division) || !Number.isFinite(duration) || duration <= 0) throw Error("Kies een geldige verdeling en akkoordduur.");
  return Math.max(1, Math.ceil(duration * division - EPS2));
}
function strumPatternForDuration(pattern, duration) {
  if (pattern == null) return void 0;
  if (!validStrumming(pattern)) throw Error("Het aanslagpatroon bevat ongeldige tellen of bassnaren.");
  const count2 = strumCellCount(duration, pattern.division);
  if (count2 > MAX_CELLS) throw Error("Gebruik maximaal 256 stappen per akkoord. Kies een ruimere verdeling of splits het akkoord.");
  const cells = Array.from({ length: count2 }, (_, i) => i < pattern.cells.length ? strumCell(pattern.cells[i].stroke, pattern.cells[i].accent) : strumCell("hold"));
  return { division: pattern.division, cells, ...pattern.bassStrings ? { bassStrings: [...pattern.bassStrings] } : {} };
}
function bassStringMatches(notes, strings) {
  if (strings == null) return true;
  const bass = notes.reduce((lowest, note) => Math.min(lowest, note.midi), Infinity);
  return notes.some((note) => note.midi === bass && strings.includes(note.string ?? note.str));
}
function continueStrum(notes, previousChord, chord, stop) {
  const last = notes.at(-1), pattern = chord.strumming;
  if (!last || previousChord?.symbol !== chord.symbol || pattern?.cells?.[0]?.stroke !== "hold" || rhythmSymbol(chord.symbol)) return;
  if (Math.abs(last.beat + last.duration - chord.beat) > EPS2) return;
  const next = pattern.cells.findIndex((cell) => cell.stroke !== "hold");
  const end = next < 0 ? stop : Math.min(stop, chord.beat + next / pattern.division);
  for (let index = notes.length - 1; index >= 0; index--) {
    const note = notes[index];
    if (Math.abs(note.beat - last.beat) > EPS2) break;
    if (Math.abs(note.beat + note.duration - chord.beat) <= EPS2) note.duration = end - note.beat;
  }
}
function fifthFor(voicing, open, root, allowed, maxFret) {
  if (!Number.isInteger(root)) return void 0;
  const fifth = pitchClass(root + 7);
  const lowest = Math.min(...voicing.map((note) => note.midi));
  const anchor = voicing.reduce((min, note) => note.fret > 0 ? Math.min(min, note.fret) : min, Infinity);
  const candidates = open.flatMap((midi, index) => {
    const string = index + 1;
    if (allowed && !allowed.includes(string)) return [];
    return Array.from({ length: maxFret + 1 }, (_, fret) => ({ midi: midi + fret, string, fret }));
  }).filter((note) => pitchClass(note.midi) === fifth && (note.fret === 0 || !Number.isFinite(anchor) && note.fret <= 4 || Math.abs(note.fret - anchor) <= 4));
  return candidates.sort((a, b) => Math.abs(a.midi - lowest) - Math.abs(b.midi - lowest) || Math.abs(a.fret - (anchor === Infinity ? 0 : anchor)) - Math.abs(b.fret - (anchor === Infinity ? 0 : anchor)) || b.string - a.string)[0];
}
function strumChordNotes(voicing, chord, stop, { open, root, maxFret = 24, bassStrings } = {}) {
  const span = stop - chord.beat, symbol = rhythmSymbol(chord.symbol);
  if (span <= EPS2) return [];
  const pattern = chord.strumming == null ? null : strumPatternForDuration(chord.strumming, span);
  if (!pattern && !symbol) return voicing.map((note) => ({ ...note, beat: chord.beat, duration: span }));
  const allowed = pattern?.bassStrings ?? bassStrings;
  const cells = pattern?.cells ?? [strumCell(symbol)];
  const division = pattern?.division ?? 1;
  const hits = cells.flatMap((cell, index) => cell.stroke === "hold" ? [] : [{ cell, index }]);
  return hits.flatMap(({ cell, index }, hitIndex) => {
    const stroke = symbol === "rest" ? "rest" : symbol === "mute" && cell.stroke !== "rest" ? "mute" : cell.stroke;
    if (stroke === "rest") return [];
    const beat2 = chord.beat + index / division, length = Math.min(stop, chord.beat + (hits[hitIndex + 1]?.index ?? Infinity) / division) - beat2;
    const sorted = voicing.map((note) => ({ ...note, string: note.string ?? note.str })).sort((a, b) => a.midi - b.midi || b.string - a.string);
    let notes = sorted;
    if (stroke === "mute") notes = open.map((midi, i) => sorted.find((note) => note.string === i + 1) ?? { string: i + 1, midi, fret: 0 });
    if (stroke === "bass") notes = [sorted.find((note) => !allowed || allowed.includes(note.string))].filter(Boolean);
    if (stroke === "bass-fifth") notes = [fifthFor(sorted, open, root, allowed, maxFret)].filter(Boolean);
    if (!notes.length) throw Error(stroke === "bass-fifth" ? "Geen kwint bereikbaar op de gekozen bassnaren bij deze greep." : "Geen speelbare aanslag op de gekozen snaren.");
    const techniques2 = [STRUM_STROKES[stroke].technique];
    if (stroke.startsWith("palm")) techniques2.push("palm-mute");
    if (stroke === "mute") techniques2.push("brush-down");
    return notes.map((note) => ({
      ...note,
      beat: beat2,
      duration: length,
      expression: { techniques: techniques2, ...cell.accent ? { articulations: ["accent"] } : {} }
    }));
  });
}

// src/note-expression.mjs
var NOTE_DYNAMICS = Object.freeze(["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sf", "sfz", "sfp", "sfpp", "fp", "rf", "rfz", "sffz", "fz", "sfzp"]);
var NOTE_ARTICULATIONS = Object.freeze(["accent", "staccato", "tenuto", "let-ring", "marcato", "staccatissimo", "portato", "spiccato", "fermata", "breath", "caesura", "scoop", "plop", "doit", "falloff", "stress", "unstress"]);
var NOTE_ORNAMENTS = Object.freeze(["trill", "turn", "inverted-turn", "delayed-turn", "mordent", "inverted-mordent", "shake", "schleifer"]);
var NOTE_TECHNIQUES = Object.freeze([
  "vibrato",
  "tremolo",
  "dead-note",
  "muted",
  "palm-mute",
  "release",
  "slide",
  "hammer-on",
  "pull-off",
  "natural-harmonic",
  "pinch-harmonic",
  "tap",
  "slap",
  "pop",
  "wide-vibrato",
  "tremolo-picking",
  "whammy",
  "shift-slide",
  "legato-slide",
  "slide-in-above",
  "slide-in-below",
  "slide-out-up",
  "slide-out-down",
  "artificial-harmonic",
  "tapped-harmonic",
  "semi-harmonic",
  "feedback",
  "pick-down",
  "pick-up",
  "fingerstyle",
  "brush-down",
  "brush-up",
  "arpeggio-down",
  "arpeggio-up",
  "rasgueado",
  "fade-in",
  "fade-out",
  "volume-swell",
  "pick-scrape",
  "dead-slap",
  "arco",
  "pizzicato"
]);
var NOTE_FINGERINGS = Object.freeze(["0", "1", "2", "3", "4", "5", "p", "i", "m", "a", "c", "T"]);
var NOTE_EXPRESSION_LABELS = Object.freeze({
  dynamic: Object.freeze(Object.fromEntries(NOTE_DYNAMICS.map((value2) => [value2, value2]))),
  articulations: Object.freeze({ accent: "Accent", staccato: "Staccato", tenuto: "Tenuto", "let-ring": "Laat uitklinken", marcato: "Marcato", staccatissimo: "Staccatissimo", portato: "Portato", spiccato: "Spiccato", fermata: "Fermate", breath: "Ademteken", caesura: "Cesuur", scoop: "Scoop", plop: "Plop", doit: "Doit", falloff: "Fall-off", stress: "Nadruk", unstress: "Zonder nadruk" }),
  ornaments: Object.freeze({ trill: "Triller", turn: "Dubbelslag", "inverted-turn": "Omgekeerde dubbelslag", "delayed-turn": "Vertraagde dubbelslag", mordent: "Mordent", "inverted-mordent": "Omgekeerde mordent", shake: "Shake", schleifer: "Schleifer" }),
  techniques: Object.freeze({
    arco: "Met de strijkstok",
    pizzicato: "Snaar tokkelen (pizzicato)",
    vibrato: "Vibrato",
    tremolo: "Tremoloplectrum (bestaande notatie)",
    "dead-note": "Dode noot",
    muted: "Gedempt",
    "palm-mute": "Palm mute",
    release: "Bend loslaten",
    slide: "Slide",
    "hammer-on": "Hammer-on",
    "pull-off": "Pull-off",
    "natural-harmonic": "Natuurlijke flageolet",
    "pinch-harmonic": "Pinch harmonic",
    tap: "Tapping",
    slap: "Slap",
    pop: "Pop",
    "wide-vibrato": "Breed vibrato",
    "tremolo-picking": "Tremoloplectrum",
    whammy: "Tremoloarm",
    "shift-slide": "Slide met nieuwe aanslag",
    "legato-slide": "Legatoslide",
    "slide-in-above": "Slide in van boven",
    "slide-in-below": "Slide in van onder",
    "slide-out-up": "Slide uit omhoog",
    "slide-out-down": "Slide uit omlaag",
    "artificial-harmonic": "Kunstmatige flageolet",
    "tapped-harmonic": "Getapte flageolet",
    "semi-harmonic": "Halve flageolet",
    feedback: "Feedback",
    "pick-down": "Neerslag",
    "pick-up": "Opslag",
    fingerstyle: "Vingerspel",
    "brush-down": "Akkoord neerslaan",
    "brush-up": "Akkoord opslaan",
    "arpeggio-down": "Arpeggio omlaag",
    "arpeggio-up": "Arpeggio omhoog",
    rasgueado: "Rasgueado",
    "fade-in": "Aanzwellen",
    "fade-out": "Uitsterven",
    "volume-swell": "Volumegolf",
    "pick-scrape": "Plectrumschraap",
    "dead-slap": "Dode slag"
  })
});
var fields = /* @__PURE__ */ new Set(["dynamic", "articulations", "techniques", "ornaments", "bend", "fingering", "text", "duration", "tremolo", "whammy", "grace", "hairpin"]);
var plain = (value2) => value2 !== null && typeof value2 === "object" && !Array.isArray(value2) && [Object.prototype, null].includes(Object.getPrototypeOf(value2));
var own = (value2, key2) => Object.hasOwn(value2, key2);
var error = () => new Error("De nootexpressie bevat een ongeldige waarde.");
var safeText = (value2, limit) => typeof value2 === "string" && value2.length <= limit && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value2);
var validId = (value2) => safeText(value2, 200) && value2.length > 0;
var exclusiveTechniqueGroups = [
  ["arco", "pizzicato"],
  ["pick-down", "pick-up", "fingerstyle"],
  ["brush-down", "brush-up", "arpeggio-down", "arpeggio-up", "rasgueado"],
  ["slide-in-above", "slide-in-below"],
  ["slide-out-up", "slide-out-down"],
  ["slide", "shift-slide", "legato-slide"],
  ["vibrato", "wide-vibrato"],
  ["natural-harmonic", "artificial-harmonic", "pinch-harmonic", "tapped-harmonic", "semi-harmonic"]
];
var exclusiveTechniques = new Map(exclusiveTechniqueGroups.flatMap((group3) => group3.map((value2) => [value2, group3])));
function validateNoteExpression(expression2, { patch = false } = {}) {
  if (!plain(expression2) || Object.keys(expression2).some((key2) => !fields.has(key2))) throw error();
  for (const [key2, value2] of Object.entries(expression2)) {
    if (patch && value2 === null) continue;
    if (key2 === "dynamic" && !NOTE_DYNAMICS.includes(value2) || key2 === "fingering" && !NOTE_FINGERINGS.includes(value2) || key2 === "text" && !safeText(value2, 160) || key2 === "duration" && (!Number.isFinite(value2) || value2 <= 0 || value2 > 256)) throw error();
    if (key2 === "articulations" || key2 === "techniques" || key2 === "ornaments") {
      const choices = key2 === "articulations" ? NOTE_ARTICULATIONS : key2 === "ornaments" ? NOTE_ORNAMENTS : NOTE_TECHNIQUES;
      if (!Array.isArray(value2) || value2.length > choices.length || new Set(value2).size !== value2.length || value2.some((mark2) => !choices.includes(mark2))) throw error();
    }
    if (key2 === "bend" && (!plain(value2) || Object.keys(value2).some((key3) => !["semitones", "release"].includes(key3)) || !Number.isFinite(value2.semitones) || value2.semitones < 0 || value2.semitones > 12 || own(value2, "release") && typeof value2.release !== "boolean")) throw error();
    if (key2 === "tremolo" && (!plain(value2) || Object.keys(value2).some((key3) => key3 !== "strokes") || !Number.isInteger(value2.strokes) || value2.strokes < 1 || value2.strokes > 5)) throw error();
    if (key2 === "whammy" && (!plain(value2) || Object.keys(value2).some((key3) => !["semitones", "release"].includes(key3)) || !Number.isFinite(value2.semitones) || value2.semitones < -12 || value2.semitones > 12 || own(value2, "release") && typeof value2.release !== "boolean")) throw error();
    if (key2 === "grace" && (!plain(value2) || Object.keys(value2).some((key3) => !["midi", "placement", "slash", "anchorMidi"].includes(key3)) || !Number.isInteger(value2.midi) || value2.midi < 0 || value2.midi > 127 || !["before", "on"].includes(value2.placement) || own(value2, "slash") && typeof value2.slash !== "boolean" || own(value2, "anchorMidi") && (!Number.isInteger(value2.anchorMidi) || value2.anchorMidi < 0 || value2.anchorMidi > 127))) throw error();
    if (key2 === "hairpin" && (!plain(value2) || Object.keys(value2).some((key3) => !["kind", "beats", "toDynamic"].includes(key3)) || !["crescendo", "diminuendo"].includes(value2.kind) || own(value2, "beats") && (!Number.isFinite(value2.beats) || value2.beats <= 0 || value2.beats > 5e4) || own(value2, "toDynamic") && !NOTE_DYNAMICS.includes(value2.toDynamic))) throw error();
  }
  return expression2;
}
function noteExpressionBendTarget(note) {
  if (!note.expression?.bend && !note.expression?.whammy) return null;
  validateNoteExpression(note.expression);
  for (const bend of [note.expression.bend, note.expression.whammy].filter(Boolean)) {
    const target = note.midi + bend.semitones;
    if (!Number.isInteger(note.midi) || target < 0 || target > 127) throw new Error("Het buigdoel valt buiten het toonbereik.");
  }
  return note.expression.bend ? note.midi + note.expression.bend.semitones : null;
}
function transposeExpressionPitches(expression2, delta) {
  if (expression2 === void 0) return void 0;
  validateNoteExpression(expression2);
  if (!Number.isInteger(delta) || delta < -127 || delta > 127) throw Error("Kies een geldige toonhoogteverplaatsing.");
  const result = structuredClone(expression2);
  if (result.grace) {
    result.grace.midi += delta;
    delete result.grace.anchorMidi;
    validateNoteExpression(result);
  }
  return result;
}
function mergeExpression(expression2 = {}, patch = {}) {
  validateNoteExpression(expression2);
  validateNoteExpression(patch, { patch: true });
  const next = { ...expression2 };
  for (const [key2, value2] of Object.entries(patch)) {
    if (value2 === null || Array.isArray(value2) && !value2.length || key2 === "text" && value2 === "") delete next[key2];
    else next[key2] = Array.isArray(value2) ? [...value2] : plain(value2) ? structuredClone(value2) : value2;
  }
  return next;
}
function withExpression(note, patch) {
  const expression2 = mergeExpression(note.expression, patch), next = { ...note };
  if (expression2.grace?.anchorMidi !== void 0) {
    const { anchorMidi, ...grace } = expression2.grace;
    expression2.grace = { ...grace, midi: grace.midi + note.midi - anchorMidi };
    validateNoteExpression(expression2);
  }
  noteExpressionBendTarget({ ...note, expression: expression2 });
  if (Object.keys(expression2).length) next.expression = expression2;
  else delete next.expression;
  if (expression2.duration !== void 0) next.duration = expression2.duration;
  for (const field of ["editId", "pitchEditIds"]) {
    const descriptor = Object.getOwnPropertyDescriptor(note, field);
    if (descriptor) Object.defineProperty(next, field, descriptor);
  }
  return next;
}
function validateNoteExpressionOverrides(overrides) {
  if (!Array.isArray(overrides) || overrides.length > 9e4) throw error();
  const seen = /* @__PURE__ */ new Set();
  for (const row of overrides) {
    if (!plain(row) || Object.keys(row).some((key2) => !["id", "expression"].includes(key2)) || !validId(row.id) || seen.has(row.id)) throw error();
    validateNoteExpression(row.expression, { patch: true });
    seen.add(row.id);
  }
  return overrides;
}
function applyExpressionOverrides(notes, overrides = []) {
  validateNoteExpressionOverrides(overrides);
  const byId3 = new Map(overrides.map((row) => [row.id, row.expression]));
  return notes.map((note, index) => {
    const patch = byId3.get(note.editId ?? `source:${index}`);
    return patch ? withExpression(note, patch) : note;
  });
}
var dynamics = { pppp: 16, ppp: 26, pp: 38, p: 50, mp: 62, mf: 78, f: 94, ff: 110, fff: 123, ffff: 127, sf: 108, sfz: 116, sfp: 108, sfpp: 108, fp: 100, rf: 104, rfz: 116, sffz: 123, fz: 112, sfzp: 116 };
var dynamicVelocity = (mark2) => dynamics[mark2];
var midiVelocity = (value2) => value2 <= 1 ? value2 * 127 : value2;
function performedNoteExpression(note) {
  if (!note.expression) return note;
  const expression2 = validateNoteExpression(note.expression), articulations = expression2.articulations ?? [], techniques2 = expression2.techniques ?? [];
  let gate = 1;
  if (articulations.includes("staccato")) gate = 0.45;
  if (articulations.includes("staccatissimo")) gate = Math.min(gate, 0.25);
  if (articulations.includes("portato")) gate = Math.min(gate, 0.75);
  if (articulations.includes("spiccato")) gate = Math.min(gate, 0.35);
  if (techniques2.includes("palm-mute")) gate = Math.min(gate, 0.55);
  if (techniques2.some((mark2) => ["dead-note", "muted", "dead-slap"].includes(mark2))) gate = Math.min(gate, 0.15);
  const next = { ...note, duration: note.duration * gate };
  if (expression2.dynamic || articulations.some((mark2) => ["accent", "marcato", "stress", "unstress"].includes(mark2))) {
    const velocity = expression2.dynamic ? dynamics[expression2.dynamic] : Number.isFinite(note.velocity) ? midiVelocity(note.velocity) : 78;
    const emphasis = articulations.includes("marcato") ? 20 : articulations.includes("accent") || articulations.includes("stress") ? 12 : articulations.includes("unstress") ? -12 : 0;
    next.velocity = Math.max(1, Math.min(127, velocity + emphasis)) / 127;
  }
  return next;
}

// src/sound-presets.json
var sound_presets_default = [
  {
    id: "0:0:0:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 0,
    isDrum: false,
    name: "Grand Piano"
  },
  {
    id: "8:0:0:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 0,
    isDrum: false,
    name: "Mellow Grand Piano"
  },
  {
    id: "0:0:1:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 1,
    isDrum: false,
    name: "Bright Grand Piano"
  },
  {
    id: "0:0:2:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 2,
    isDrum: false,
    name: "Electric Grand"
  },
  {
    id: "0:0:3:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 3,
    isDrum: false,
    name: "Honky-Tonk Piano"
  },
  {
    id: "0:0:4:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 4,
    isDrum: false,
    name: "Tine Electric Piano"
  },
  {
    id: "8:0:4:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 4,
    isDrum: false,
    name: "Detuned Tine EP"
  },
  {
    id: "0:0:5:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 5,
    isDrum: false,
    name: "FM Electric Piano"
  },
  {
    id: "8:0:5:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 5,
    isDrum: false,
    name: "Detuned FM EP"
  },
  {
    id: "0:0:6:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 6,
    isDrum: false,
    name: "Harpsichord"
  },
  {
    id: "8:0:6:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 6,
    isDrum: false,
    name: "Coupled Harpsichord"
  },
  {
    id: "0:0:7:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 7,
    isDrum: false,
    name: "Clavinet"
  },
  {
    id: "0:0:8:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 8,
    isDrum: false,
    name: "Celesta"
  },
  {
    id: "0:0:9:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 9,
    isDrum: false,
    name: "Glockenspiel"
  },
  {
    id: "0:0:10:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 10,
    isDrum: false,
    name: "Music Box"
  },
  {
    id: "0:0:11:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 11,
    isDrum: false,
    name: "Vibraphone"
  },
  {
    id: "0:0:12:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 12,
    isDrum: false,
    name: "Marimba"
  },
  {
    id: "0:0:13:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 13,
    isDrum: false,
    name: "Xylophone"
  },
  {
    id: "0:0:14:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 14,
    isDrum: false,
    name: "Tubular Bells"
  },
  {
    id: "8:0:14:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 14,
    isDrum: false,
    name: "Church Bell"
  },
  {
    id: "0:0:15:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 15,
    isDrum: false,
    name: "Dulcimer"
  },
  {
    id: "0:0:16:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 16,
    isDrum: false,
    name: "Drawbar Organ"
  },
  {
    id: "8:0:16:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 16,
    isDrum: false,
    name: "Detuned Organ 1"
  },
  {
    id: "17:0:16:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 16,
    isDrum: false,
    name: "Drawbar Organ Expr."
  },
  {
    id: "18:0:16:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 16,
    isDrum: false,
    name: "Detuned Org. 1 Expr."
  },
  {
    id: "0:0:17:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 17,
    isDrum: false,
    name: "Percussive Organ"
  },
  {
    id: "8:0:17:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 17,
    isDrum: false,
    name: "Detuned Organ 2"
  },
  {
    id: "17:0:17:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 17,
    isDrum: false,
    name: "Perc. Organ Expr."
  },
  {
    id: "18:0:17:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 17,
    isDrum: false,
    name: "Detuned Org. 2 Expr."
  },
  {
    id: "0:0:18:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 18,
    isDrum: false,
    name: "Rock Organ"
  },
  {
    id: "17:0:18:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 18,
    isDrum: false,
    name: "Rock Organ Expr."
  },
  {
    id: "0:0:19:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 19,
    isDrum: false,
    name: "Church Organ"
  },
  {
    id: "8:0:19:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 19,
    isDrum: false,
    name: "Church Organ 2"
  },
  {
    id: "17:0:19:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 19,
    isDrum: false,
    name: "Church Organ Expr."
  },
  {
    id: "18:0:19:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 19,
    isDrum: false,
    name: "Church Organ 2 Expr."
  },
  {
    id: "0:0:20:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 20,
    isDrum: false,
    name: "Reed Organ"
  },
  {
    id: "17:0:20:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 20,
    isDrum: false,
    name: "Reed Organ Expr."
  },
  {
    id: "0:0:21:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 21,
    isDrum: false,
    name: "Accordion"
  },
  {
    id: "8:0:21:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 21,
    isDrum: false,
    name: "Italian Accordion"
  },
  {
    id: "17:0:21:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 21,
    isDrum: false,
    name: "Accordion Expr."
  },
  {
    id: "18:0:21:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 21,
    isDrum: false,
    name: "It. Accordion Expr."
  },
  {
    id: "0:0:22:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 22,
    isDrum: false,
    name: "Harmonica"
  },
  {
    id: "17:0:22:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 22,
    isDrum: false,
    name: "Harmonica Expr."
  },
  {
    id: "0:0:23:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 23,
    isDrum: false,
    name: "Bandoneon"
  },
  {
    id: "17:0:23:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 23,
    isDrum: false,
    name: "Bandoneon Expr."
  },
  {
    id: "0:0:24:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 24,
    isDrum: false,
    name: "Nylon String Guitar"
  },
  {
    id: "8:0:24:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 24,
    isDrum: false,
    name: "Ukulele"
  },
  {
    id: "0:0:25:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 25,
    isDrum: false,
    name: "Steel String Guitar"
  },
  {
    id: "8:0:25:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 25,
    isDrum: false,
    name: "12-String Guitar"
  },
  {
    id: "16:0:25:0",
    bankMSB: 16,
    bankLSB: 0,
    program: 25,
    isDrum: false,
    name: "Mandolin"
  },
  {
    id: "0:0:26:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 26,
    isDrum: false,
    name: "Jazz Guitar"
  },
  {
    id: "8:0:26:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 26,
    isDrum: false,
    name: "Hawaiian Guitar"
  },
  {
    id: "0:0:27:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 27,
    isDrum: false,
    name: "Clean Guitar"
  },
  {
    id: "0:0:28:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 28,
    isDrum: false,
    name: "Palm Muted Guitar"
  },
  {
    id: "8:0:28:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 28,
    isDrum: false,
    name: "Funk Guitar"
  },
  {
    id: "0:0:29:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 29,
    isDrum: false,
    name: "Overdrive Guitar"
  },
  {
    id: "0:0:30:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 30,
    isDrum: false,
    name: "Distortion Guitar"
  },
  {
    id: "8:0:30:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 30,
    isDrum: false,
    name: "Feedback Guitar"
  },
  {
    id: "0:0:31:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 31,
    isDrum: false,
    name: "Guitar Harmonics"
  },
  {
    id: "8:0:31:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 31,
    isDrum: false,
    name: "Guitar Feedback"
  },
  {
    id: "0:0:32:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 32,
    isDrum: false,
    name: "Acoustic Bass"
  },
  {
    id: "0:0:33:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 33,
    isDrum: false,
    name: "Fingered Bass"
  },
  {
    id: "0:0:34:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 34,
    isDrum: false,
    name: "Picked Bass"
  },
  {
    id: "0:0:35:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 35,
    isDrum: false,
    name: "Fretless Bass"
  },
  {
    id: "0:0:36:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 36,
    isDrum: false,
    name: "Slap Bass"
  },
  {
    id: "0:0:37:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 37,
    isDrum: false,
    name: "Pop Bass"
  },
  {
    id: "0:0:38:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 38,
    isDrum: false,
    name: "Synth Bass 1"
  },
  {
    id: "8:0:38:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 38,
    isDrum: false,
    name: "Synth Bass 3"
  },
  {
    id: "0:0:39:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 39,
    isDrum: false,
    name: "Synth Bass 2"
  },
  {
    id: "8:0:39:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 39,
    isDrum: false,
    name: "Synth Bass 4"
  },
  {
    id: "0:0:40:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 40,
    isDrum: false,
    name: "Violin"
  },
  {
    id: "8:0:40:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 40,
    isDrum: false,
    name: "Slow Violin"
  },
  {
    id: "17:0:40:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 40,
    isDrum: false,
    name: "Violin Expr."
  },
  {
    id: "18:0:40:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 40,
    isDrum: false,
    name: "Slow Violin Expr."
  },
  {
    id: "0:0:41:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 41,
    isDrum: false,
    name: "Viola"
  },
  {
    id: "17:0:41:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 41,
    isDrum: false,
    name: "Viola Expr."
  },
  {
    id: "0:0:42:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 42,
    isDrum: false,
    name: "Cello"
  },
  {
    id: "17:0:42:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 42,
    isDrum: false,
    name: "Cello Expr."
  },
  {
    id: "0:0:43:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 43,
    isDrum: false,
    name: "Contrabass"
  },
  {
    id: "17:0:43:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 43,
    isDrum: false,
    name: "Contrabass Expr."
  },
  {
    id: "0:0:44:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Strings Tremolo"
  },
  {
    id: "17:0:44:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Strings Trem Expr."
  },
  {
    id: "20:0:44:0",
    bankMSB: 20,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violins Tremolo"
  },
  {
    id: "21:0:44:0",
    bankMSB: 21,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violins Trem Expr."
  },
  {
    id: "25:0:44:0",
    bankMSB: 25,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violins2 Tremolo"
  },
  {
    id: "26:0:44:0",
    bankMSB: 26,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violins2 Trem Expr."
  },
  {
    id: "30:0:44:0",
    bankMSB: 30,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violas Tremolo"
  },
  {
    id: "31:0:44:0",
    bankMSB: 31,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Violas Trem Expr."
  },
  {
    id: "40:0:44:0",
    bankMSB: 40,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Celli Tremolo"
  },
  {
    id: "41:0:44:0",
    bankMSB: 41,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Celli Trem Expr."
  },
  {
    id: "50:0:44:0",
    bankMSB: 50,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Basses Tremolo"
  },
  {
    id: "51:0:44:0",
    bankMSB: 51,
    bankLSB: 0,
    program: 44,
    isDrum: false,
    name: "Basses Trem Expr."
  },
  {
    id: "0:0:45:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Strings Pizzicato"
  },
  {
    id: "20:0:45:0",
    bankMSB: 20,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Violins Pizzicato"
  },
  {
    id: "25:0:45:0",
    bankMSB: 25,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Violins2 Pizzicato"
  },
  {
    id: "30:0:45:0",
    bankMSB: 30,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Violas Pizzicato"
  },
  {
    id: "40:0:45:0",
    bankMSB: 40,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Celli Pizzicato"
  },
  {
    id: "50:0:45:0",
    bankMSB: 50,
    bankLSB: 0,
    program: 45,
    isDrum: false,
    name: "Basses Pizzicato"
  },
  {
    id: "0:0:46:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 46,
    isDrum: false,
    name: "Harp"
  },
  {
    id: "0:0:47:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 47,
    isDrum: false,
    name: "Timpani"
  },
  {
    id: "0:0:48:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Strings Fast"
  },
  {
    id: "8:0:48:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Orchestral Pad"
  },
  {
    id: "17:0:48:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Strings Fast Expr."
  },
  {
    id: "20:0:48:0",
    bankMSB: 20,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violins Fast"
  },
  {
    id: "21:0:48:0",
    bankMSB: 21,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violins Fast Expr."
  },
  {
    id: "25:0:48:0",
    bankMSB: 25,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violins2 Fast"
  },
  {
    id: "26:0:48:0",
    bankMSB: 26,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violins2 Fast Expr."
  },
  {
    id: "30:0:48:0",
    bankMSB: 30,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violas Fast"
  },
  {
    id: "31:0:48:0",
    bankMSB: 31,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Violas Fast Expr."
  },
  {
    id: "40:0:48:0",
    bankMSB: 40,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Celli Fast"
  },
  {
    id: "41:0:48:0",
    bankMSB: 41,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Celli Fast Expr."
  },
  {
    id: "50:0:48:0",
    bankMSB: 50,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Basses Fast"
  },
  {
    id: "51:0:48:0",
    bankMSB: 51,
    bankLSB: 0,
    program: 48,
    isDrum: false,
    name: "Basses Fast Expr."
  },
  {
    id: "0:0:49:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Strings Slow"
  },
  {
    id: "17:0:49:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Strings Slow Expr."
  },
  {
    id: "20:0:49:0",
    bankMSB: 20,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violins Slow"
  },
  {
    id: "21:0:49:0",
    bankMSB: 21,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violins Slow Expr."
  },
  {
    id: "25:0:49:0",
    bankMSB: 25,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violins2 Slow"
  },
  {
    id: "26:0:49:0",
    bankMSB: 26,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violins2 Slow Expr."
  },
  {
    id: "30:0:49:0",
    bankMSB: 30,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violas Slow"
  },
  {
    id: "31:0:49:0",
    bankMSB: 31,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Violas Slow Expr."
  },
  {
    id: "40:0:49:0",
    bankMSB: 40,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Celli Slow"
  },
  {
    id: "41:0:49:0",
    bankMSB: 41,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Celli Slow Expr."
  },
  {
    id: "50:0:49:0",
    bankMSB: 50,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Basses Slow"
  },
  {
    id: "51:0:49:0",
    bankMSB: 51,
    bankLSB: 0,
    program: 49,
    isDrum: false,
    name: "Basses Slow Expr."
  },
  {
    id: "0:0:50:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 50,
    isDrum: false,
    name: "Synth Strings 1"
  },
  {
    id: "8:0:50:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 50,
    isDrum: false,
    name: "Synth Strings 3"
  },
  {
    id: "17:0:50:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 50,
    isDrum: false,
    name: "Syn. Strings 1 Expr."
  },
  {
    id: "18:0:50:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 50,
    isDrum: false,
    name: "Synth Strings3 Expr."
  },
  {
    id: "0:0:51:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 51,
    isDrum: false,
    name: "Synth Strings 2"
  },
  {
    id: "17:0:51:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 51,
    isDrum: false,
    name: "Syn. Strings 2 Expr."
  },
  {
    id: "0:0:52:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 52,
    isDrum: false,
    name: "Choir Aahs"
  },
  {
    id: "17:0:52:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 52,
    isDrum: false,
    name: "Choir Aahs Expr."
  },
  {
    id: "0:0:53:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 53,
    isDrum: false,
    name: "Voice Oohs"
  },
  {
    id: "17:0:53:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 53,
    isDrum: false,
    name: "Voice Oohs Expr."
  },
  {
    id: "0:0:54:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 54,
    isDrum: false,
    name: "Synth Voice"
  },
  {
    id: "17:0:54:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 54,
    isDrum: false,
    name: "Synth Voice Expr."
  },
  {
    id: "0:0:55:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 55,
    isDrum: false,
    name: "Orchestra Hit"
  },
  {
    id: "0:0:56:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 56,
    isDrum: false,
    name: "Trumpet"
  },
  {
    id: "17:0:56:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 56,
    isDrum: false,
    name: "Trumpet Expr."
  },
  {
    id: "0:0:57:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 57,
    isDrum: false,
    name: "Trombone"
  },
  {
    id: "17:0:57:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 57,
    isDrum: false,
    name: "Trombone Expr."
  },
  {
    id: "0:0:58:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 58,
    isDrum: false,
    name: "Tuba"
  },
  {
    id: "17:0:58:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 58,
    isDrum: false,
    name: "Tuba Expr."
  },
  {
    id: "0:0:59:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 59,
    isDrum: false,
    name: "Harmon Mute Trumpet"
  },
  {
    id: "17:0:59:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 59,
    isDrum: false,
    name: "Hmn. Mute Tpt. Expr."
  },
  {
    id: "0:0:60:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 60,
    isDrum: false,
    name: "French Horns"
  },
  {
    id: "17:0:60:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 60,
    isDrum: false,
    name: "French Horns Expr."
  },
  {
    id: "0:0:61:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 61,
    isDrum: false,
    name: "Brass Section"
  },
  {
    id: "8:0:61:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 61,
    isDrum: false,
    name: "Brass 2"
  },
  {
    id: "17:0:61:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 61,
    isDrum: false,
    name: "Brass Section Expr."
  },
  {
    id: "18:0:61:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 61,
    isDrum: false,
    name: "Brass 2 Expr."
  },
  {
    id: "0:0:62:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 62,
    isDrum: false,
    name: "Synth Brass 1"
  },
  {
    id: "8:0:62:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 62,
    isDrum: false,
    name: "Synth Brass 3"
  },
  {
    id: "17:0:62:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 62,
    isDrum: false,
    name: "Synth Brass 1 Expr."
  },
  {
    id: "18:0:62:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 62,
    isDrum: false,
    name: "Synth Brass 3 Expr."
  },
  {
    id: "0:0:63:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 63,
    isDrum: false,
    name: "Synth Brass 2"
  },
  {
    id: "8:0:63:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 63,
    isDrum: false,
    name: "Synth Brass 4"
  },
  {
    id: "17:0:63:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 63,
    isDrum: false,
    name: "Synth Brass 2 Expr."
  },
  {
    id: "18:0:63:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 63,
    isDrum: false,
    name: "Synth Brass 4 Expr."
  },
  {
    id: "0:0:64:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 64,
    isDrum: false,
    name: "Soprano Sax"
  },
  {
    id: "17:0:64:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 64,
    isDrum: false,
    name: "Soprano Sax Expr."
  },
  {
    id: "0:0:65:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 65,
    isDrum: false,
    name: "Alto Sax"
  },
  {
    id: "17:0:65:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 65,
    isDrum: false,
    name: "Alto Sax Expr."
  },
  {
    id: "0:0:66:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 66,
    isDrum: false,
    name: "Tenor Sax"
  },
  {
    id: "17:0:66:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 66,
    isDrum: false,
    name: "Tenor Sax Expr."
  },
  {
    id: "0:0:67:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 67,
    isDrum: false,
    name: "Baritone Sax"
  },
  {
    id: "17:0:67:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 67,
    isDrum: false,
    name: "Baritone Sax Expr."
  },
  {
    id: "0:0:68:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 68,
    isDrum: false,
    name: "Oboe"
  },
  {
    id: "17:0:68:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 68,
    isDrum: false,
    name: "Oboe Expr."
  },
  {
    id: "0:0:69:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 69,
    isDrum: false,
    name: "English Horn"
  },
  {
    id: "17:0:69:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 69,
    isDrum: false,
    name: "English Horn Expr."
  },
  {
    id: "0:0:70:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 70,
    isDrum: false,
    name: "Bassoon"
  },
  {
    id: "17:0:70:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 70,
    isDrum: false,
    name: "Bassoon Expr."
  },
  {
    id: "0:0:71:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 71,
    isDrum: false,
    name: "Clarinet"
  },
  {
    id: "17:0:71:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 71,
    isDrum: false,
    name: "Clarinet Expr."
  },
  {
    id: "0:0:72:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 72,
    isDrum: false,
    name: "Piccolo"
  },
  {
    id: "17:0:72:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 72,
    isDrum: false,
    name: "Piccolo Expr."
  },
  {
    id: "0:0:73:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 73,
    isDrum: false,
    name: "Flute"
  },
  {
    id: "17:0:73:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 73,
    isDrum: false,
    name: "Flute Expr."
  },
  {
    id: "0:0:74:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 74,
    isDrum: false,
    name: "Recorder"
  },
  {
    id: "17:0:74:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 74,
    isDrum: false,
    name: "Recorder Expr."
  },
  {
    id: "0:0:75:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 75,
    isDrum: false,
    name: "Pan Flute"
  },
  {
    id: "17:0:75:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 75,
    isDrum: false,
    name: "Pan Flute Expr."
  },
  {
    id: "0:0:76:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 76,
    isDrum: false,
    name: "Bottle Chiff"
  },
  {
    id: "17:0:76:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 76,
    isDrum: false,
    name: "Bottle Chiff Expr."
  },
  {
    id: "0:0:77:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 77,
    isDrum: false,
    name: "Shakuhachi"
  },
  {
    id: "17:0:77:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 77,
    isDrum: false,
    name: "Shakuhachi Expr."
  },
  {
    id: "0:0:78:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 78,
    isDrum: false,
    name: "Whistle"
  },
  {
    id: "17:0:78:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 78,
    isDrum: false,
    name: "Whistle Expr."
  },
  {
    id: "0:0:79:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 79,
    isDrum: false,
    name: "Ocarina"
  },
  {
    id: "17:0:79:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 79,
    isDrum: false,
    name: "Ocarina Expr."
  },
  {
    id: "0:0:80:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 80,
    isDrum: false,
    name: "Square Lead"
  },
  {
    id: "8:0:80:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 80,
    isDrum: false,
    name: "Sine Wave"
  },
  {
    id: "17:0:80:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 80,
    isDrum: false,
    name: "Square Lead Expr."
  },
  {
    id: "18:0:80:0",
    bankMSB: 18,
    bankLSB: 0,
    program: 80,
    isDrum: false,
    name: "Sine Wave Expr."
  },
  {
    id: "0:0:81:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 81,
    isDrum: false,
    name: "Saw Lead"
  },
  {
    id: "17:0:81:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 81,
    isDrum: false,
    name: "Saw Lead Expr."
  },
  {
    id: "20:0:81:0",
    bankMSB: 20,
    bankLSB: 0,
    program: 81,
    isDrum: false,
    name: "Detuned Saw"
  },
  {
    id: "21:0:81:0",
    bankMSB: 21,
    bankLSB: 0,
    program: 81,
    isDrum: false,
    name: "Detuned Saw Expr."
  },
  {
    id: "0:0:82:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 82,
    isDrum: false,
    name: "Calliope Lead"
  },
  {
    id: "17:0:82:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 82,
    isDrum: false,
    name: "Calliope Lead Expr."
  },
  {
    id: "0:0:83:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 83,
    isDrum: false,
    name: "Chiffer Lead"
  },
  {
    id: "17:0:83:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 83,
    isDrum: false,
    name: "Chiffer Lead Expr."
  },
  {
    id: "0:0:84:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 84,
    isDrum: false,
    name: "Charang"
  },
  {
    id: "17:0:84:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 84,
    isDrum: false,
    name: "Charang Expr."
  },
  {
    id: "0:0:85:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 85,
    isDrum: false,
    name: "Solo Vox"
  },
  {
    id: "17:0:85:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 85,
    isDrum: false,
    name: "Solo Vox Expr."
  },
  {
    id: "0:0:86:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 86,
    isDrum: false,
    name: "5th Saw Wave"
  },
  {
    id: "17:0:86:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 86,
    isDrum: false,
    name: "5th Saw Wave Expr."
  },
  {
    id: "0:0:87:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 87,
    isDrum: false,
    name: "Bass & Lead"
  },
  {
    id: "17:0:87:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 87,
    isDrum: false,
    name: "Bass & Lead Expr."
  },
  {
    id: "0:0:88:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 88,
    isDrum: false,
    name: "Fantasia"
  },
  {
    id: "0:0:89:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 89,
    isDrum: false,
    name: "Warm Pad"
  },
  {
    id: "17:0:89:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 89,
    isDrum: false,
    name: "Warm Pad Expr."
  },
  {
    id: "0:0:90:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 90,
    isDrum: false,
    name: "Polysynth"
  },
  {
    id: "17:0:90:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 90,
    isDrum: false,
    name: "Polysynth Expr."
  },
  {
    id: "0:0:91:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 91,
    isDrum: false,
    name: "Space Voice"
  },
  {
    id: "17:0:91:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 91,
    isDrum: false,
    name: "Space Voice Expr."
  },
  {
    id: "0:0:92:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 92,
    isDrum: false,
    name: "Bowed Glass"
  },
  {
    id: "17:0:92:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 92,
    isDrum: false,
    name: "Bowed Glass Expr."
  },
  {
    id: "0:0:93:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 93,
    isDrum: false,
    name: "Metal Pad"
  },
  {
    id: "17:0:93:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 93,
    isDrum: false,
    name: "Metal Pad Expr."
  },
  {
    id: "0:0:94:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 94,
    isDrum: false,
    name: "Halo Pad"
  },
  {
    id: "17:0:94:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 94,
    isDrum: false,
    name: "Halo Pad Expr."
  },
  {
    id: "0:0:95:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 95,
    isDrum: false,
    name: "Sweep Pad"
  },
  {
    id: "17:0:95:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 95,
    isDrum: false,
    name: "Sweep Pad Expr."
  },
  {
    id: "0:0:96:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 96,
    isDrum: false,
    name: "Ice Rain"
  },
  {
    id: "0:0:97:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 97,
    isDrum: false,
    name: "Soundtrack"
  },
  {
    id: "17:0:97:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 97,
    isDrum: false,
    name: "Soundtrack Expr."
  },
  {
    id: "0:0:98:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 98,
    isDrum: false,
    name: "Crystal"
  },
  {
    id: "0:0:99:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 99,
    isDrum: false,
    name: "Atmosphere"
  },
  {
    id: "17:0:99:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 99,
    isDrum: false,
    name: "Atmosphere Expr."
  },
  {
    id: "0:0:100:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 100,
    isDrum: false,
    name: "Brightness"
  },
  {
    id: "0:0:101:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 101,
    isDrum: false,
    name: "Goblin"
  },
  {
    id: "17:0:101:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 101,
    isDrum: false,
    name: "Goblin Expr."
  },
  {
    id: "0:0:102:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 102,
    isDrum: false,
    name: "Echo Drops"
  },
  {
    id: "17:0:102:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 102,
    isDrum: false,
    name: "Echo Drops Expr."
  },
  {
    id: "0:0:103:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 103,
    isDrum: false,
    name: "Star Theme"
  },
  {
    id: "17:0:103:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 103,
    isDrum: false,
    name: "Star Theme Expr."
  },
  {
    id: "0:0:104:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 104,
    isDrum: false,
    name: "Sitar"
  },
  {
    id: "0:0:105:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 105,
    isDrum: false,
    name: "Banjo"
  },
  {
    id: "0:0:106:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 106,
    isDrum: false,
    name: "Shamisen"
  },
  {
    id: "0:0:107:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 107,
    isDrum: false,
    name: "Koto"
  },
  {
    id: "8:0:107:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 107,
    isDrum: false,
    name: "Taisho Koto"
  },
  {
    id: "0:0:108:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 108,
    isDrum: false,
    name: "Kalimba"
  },
  {
    id: "0:0:109:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 109,
    isDrum: false,
    name: "Bagpipe"
  },
  {
    id: "0:0:110:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 110,
    isDrum: false,
    name: "Fiddle"
  },
  {
    id: "17:0:110:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 110,
    isDrum: false,
    name: "Fiddle Expr."
  },
  {
    id: "0:0:111:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 111,
    isDrum: false,
    name: "Shenai"
  },
  {
    id: "17:0:111:0",
    bankMSB: 17,
    bankLSB: 0,
    program: 111,
    isDrum: false,
    name: "Shenai Expr."
  },
  {
    id: "0:0:112:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 112,
    isDrum: false,
    name: "Tinker Bell"
  },
  {
    id: "0:0:113:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 113,
    isDrum: false,
    name: "Agogo"
  },
  {
    id: "0:0:114:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 114,
    isDrum: false,
    name: "Steel Drums"
  },
  {
    id: "0:0:115:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 115,
    isDrum: false,
    name: "Woodblock"
  },
  {
    id: "1:0:115:0",
    bankMSB: 1,
    bankLSB: 0,
    program: 115,
    isDrum: false,
    name: "Temple Blocks"
  },
  {
    id: "8:0:115:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 115,
    isDrum: false,
    name: "Castanets"
  },
  {
    id: "0:0:116:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 116,
    isDrum: false,
    name: "Taiko Drum"
  },
  {
    id: "8:0:116:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 116,
    isDrum: false,
    name: "Concert Bass Drum"
  },
  {
    id: "0:0:117:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 117,
    isDrum: false,
    name: "Melodic Tom"
  },
  {
    id: "8:0:117:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 117,
    isDrum: false,
    name: "Melo Tom 2"
  },
  {
    id: "0:0:118:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 118,
    isDrum: false,
    name: "Synth Drum"
  },
  {
    id: "8:0:118:0",
    bankMSB: 8,
    bankLSB: 0,
    program: 118,
    isDrum: false,
    name: "808 Tom"
  },
  {
    id: "0:0:119:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 119,
    isDrum: false,
    name: "Reverse Cymbal"
  },
  {
    id: "0:0:120:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 120,
    isDrum: false,
    name: "Fret Noise"
  },
  {
    id: "0:0:121:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 121,
    isDrum: false,
    name: "Breath Noise"
  },
  {
    id: "0:0:122:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 122,
    isDrum: false,
    name: "Sea Shore"
  },
  {
    id: "0:0:123:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 123,
    isDrum: false,
    name: "Bird Tweet"
  },
  {
    id: "0:0:124:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 124,
    isDrum: false,
    name: "Telephone"
  },
  {
    id: "0:0:125:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 125,
    isDrum: false,
    name: "Helicopter"
  },
  {
    id: "0:0:126:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 126,
    isDrum: false,
    name: "Applause"
  },
  {
    id: "0:0:127:0",
    bankMSB: 0,
    bankLSB: 0,
    program: 127,
    isDrum: false,
    name: "Gun Shot"
  },
  {
    id: "0:0:0:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 0,
    isDrum: true,
    name: "Standard"
  },
  {
    id: "0:0:1:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 1,
    isDrum: true,
    name: "Standard 1"
  },
  {
    id: "0:0:2:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 2,
    isDrum: true,
    name: "Standard 2"
  },
  {
    id: "0:0:3:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 3,
    isDrum: true,
    name: "Standard 3"
  },
  {
    id: "0:0:4:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 4,
    isDrum: true,
    name: "Standard 4"
  },
  {
    id: "0:0:5:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 5,
    isDrum: true,
    name: "Standard 5"
  },
  {
    id: "0:0:6:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 6,
    isDrum: true,
    name: "Standard 6"
  },
  {
    id: "0:0:7:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 7,
    isDrum: true,
    name: "Standard 7"
  },
  {
    id: "0:0:8:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 8,
    isDrum: true,
    name: "Room"
  },
  {
    id: "0:0:9:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 9,
    isDrum: true,
    name: "Room 1"
  },
  {
    id: "0:0:10:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 10,
    isDrum: true,
    name: "Room 2"
  },
  {
    id: "0:0:11:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 11,
    isDrum: true,
    name: "Room 3"
  },
  {
    id: "0:0:12:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 12,
    isDrum: true,
    name: "Room 4"
  },
  {
    id: "0:0:13:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 13,
    isDrum: true,
    name: "Room 5"
  },
  {
    id: "0:0:14:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 14,
    isDrum: true,
    name: "Room 6"
  },
  {
    id: "0:0:15:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 15,
    isDrum: true,
    name: "Room 7"
  },
  {
    id: "0:0:16:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 16,
    isDrum: true,
    name: "Power"
  },
  {
    id: "0:0:17:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 17,
    isDrum: true,
    name: "Power 1"
  },
  {
    id: "0:0:18:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 18,
    isDrum: true,
    name: "Power 2"
  },
  {
    id: "0:0:19:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 19,
    isDrum: true,
    name: "Power 3"
  },
  {
    id: "0:0:24:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 24,
    isDrum: true,
    name: "Electronic"
  },
  {
    id: "0:0:25:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 25,
    isDrum: true,
    name: "TR-808"
  },
  {
    id: "0:0:32:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 32,
    isDrum: true,
    name: "Jazz"
  },
  {
    id: "0:0:33:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 33,
    isDrum: true,
    name: "Jazz 1"
  },
  {
    id: "0:0:34:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 34,
    isDrum: true,
    name: "Jazz 2"
  },
  {
    id: "0:0:35:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 35,
    isDrum: true,
    name: "Jazz 3"
  },
  {
    id: "0:0:36:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 36,
    isDrum: true,
    name: "Jazz 4"
  },
  {
    id: "0:0:40:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 40,
    isDrum: true,
    name: "Brush"
  },
  {
    id: "0:0:41:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 41,
    isDrum: true,
    name: "Brush 1"
  },
  {
    id: "0:0:42:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 42,
    isDrum: true,
    name: "Brush 2"
  },
  {
    id: "0:0:48:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 48,
    isDrum: true,
    name: "Orchestra Kit"
  },
  {
    id: "0:0:56:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 56,
    isDrum: true,
    name: "Marching Snare"
  },
  {
    id: "0:0:57:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 57,
    isDrum: true,
    name: "OldMarchingBass"
  },
  {
    id: "0:0:58:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 58,
    isDrum: true,
    name: "Marching Cymbals"
  },
  {
    id: "0:0:59:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 59,
    isDrum: true,
    name: "Marching Bass"
  },
  {
    id: "0:0:64:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 64,
    isDrum: true,
    name: "User Drum Set 1"
  },
  {
    id: "0:0:65:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 65,
    isDrum: true,
    name: "User Drum Set 2"
  },
  {
    id: "0:0:95:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 95,
    isDrum: true,
    name: "OldMarchingTenor"
  },
  {
    id: "0:0:96:1",
    bankMSB: 0,
    bankLSB: 0,
    program: 96,
    isDrum: true,
    name: "Marching Tenor"
  }
];

// src/recording-catalog.json
var recording_catalog_default = [
  {
    id: "acoustic-jazz-drum-kit",
    name: "Akoestisch jazzdrumstel",
    family: "Drumstellen",
    category: "membranophone",
    excitation: "Stokken slaan de vellen en bekkens aan. De hi-hat kan open klinken, dicht klinken of met het pedaal sluiten.",
    source: {
      name: "Versilian Studios en Karoryfer Samples \xB7 Austin McMahon",
      url: "https://github.com/sfzinstruments/virtuosity_drums/tree/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc",
      license: "CC0-1.0",
      licenseFile: "recordings/Virtuosity-Drums-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499"
    },
    file: "acoustic-jazz-drum-kit.sf3",
    bytes: 2861940,
    sha256: "94713656d0681e3d5ad4ed55c6976596e98db1cdb0d5235c4b58a6a7769326ed",
    program: 32,
    bankMSB: 0,
    bankLSB: 0,
    patchProgram: 113,
    range: [
      35,
      59
    ],
    aliases: [
      "jazz drums",
      "drumkit",
      "slagwerk",
      "bekkens",
      "idiofonen"
    ],
    techniques: [
      "stokken",
      "rimshot",
      "cross-stick",
      "hi-hat open/dicht/pedaal"
    ],
    pitch: "unpitched",
    keys: [
      35,
      36,
      37,
      38,
      39,
      40,
      41,
      42,
      43,
      44,
      45,
      46,
      47,
      48,
      49,
      50,
      51,
      53,
      55,
      57,
      59
    ],
    oneShot: true,
    isDrum: true
  },
  {
    id: "acoustic-steel-string-guitar",
    name: "Akoestische gitaar \xB7 stalen snaren",
    family: "Gitaar",
    category: "chordophone",
    excitation: "De aangeslagen stalen snaren dragen meer hoge boventonen en blijven langer resoneren in de klankkast. Iedere gespeelde toon gebruikt een opname van de passende snaar.",
    source: {
      name: "Meta Creative Audio \xB7 Meta Open Sound",
      url: "https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-steel-guitar",
      license: "CC0-1.0",
      licenseFile: "recordings/Meta-Open-Sound-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      revision: "514c926efecdb3c7812bf00eedf8e5c8d61dd681"
    },
    file: "acoustic-steel-string-guitar.sf3",
    bytes: 10788176,
    sha256: "26b77806a5c3fc6b374cdaa3d32283fa4f191d311a06976c2064ccd21cb22862",
    program: 25,
    bankMSB: 117,
    bankLSB: 0,
    patchProgram: 25,
    range: [
      40,
      84
    ],
    defaultFor: 25,
    aliases: [
      "staalsnarige gitaar",
      "steel string",
      "western gitaar",
      "akoestische gitaar"
    ],
    techniques: [
      "drie aanslagsterktes"
    ],
    pitch: "pitched"
  },
  {
    id: "agogo",
    name: "Agog\xF4 \xB7 dubbele bel",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok raakt twee ijzeren bellen, hoog en laag. Het metaal behoudt per bel zijn eigen klank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Agogo%20Bells.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "0bf398b9d3f767035d233736335d9f9da2dae9921a4ed6cbadb3d3613d1730a3"
    },
    file: "agogo.sf3",
    bytes: 102774,
    sha256: "5e8106c2aea1bceb8745cf6a4c7188021926dfda92c14bf55d08f8d8fb0c1030",
    program: 113,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 45,
    range: [
      60,
      61
    ],
    defaultFor: 113,
    techniques: [
      "Korte bellaanslag"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "alto-flute-g",
    name: "Altfluit in G",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISaltoflute.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "alto-flute-g.sf3",
    bytes: 3175136,
    sha256: "45c06e5a4bddcb426fdf9fe446c7267da1d396d5383907fa1be507cb45f4fec4",
    program: 73,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 73,
    range: [
      55,
      91
    ],
    aliases: [
      "alto flute"
    ],
    techniques: [
      "aangehouden toon met vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "alto-sax-eb-vibrato",
    name: "Altsaxofoon in Es \xB7 vibrato",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISaltosaxophone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "alto-sax-eb-vibrato.sf3",
    bytes: 3597640,
    sha256: "92c6b71140e6d4ca6df9520ce9018aaacdfd0096d193e14a0c40776103032103",
    program: 65,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 65,
    range: [
      49,
      80
    ],
    techniques: [
      "vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65,
    techniqueOf: "alto-sax-eb",
    technique: "vibrato"
  },
  {
    id: "alto-sax-eb",
    name: "Altsaxofoon in Es",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISaltosaxophone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "alto-sax-eb.sf3",
    bytes: 3566484,
    sha256: "8a7d4e156e37a64060eb67bbda15ea810fc3490db76a5de373552a0764eae8e6",
    program: 65,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 65,
    range: [
      49,
      80
    ],
    defaultFor: 65,
    aliases: [
      "altsax",
      "alto saxophone"
    ],
    techniques: [
      "aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "anvil",
    name: "Aambeeld",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een hamer slaat op een metalen aambeeld. De klank begint scherp en heeft een metaalachtige resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Anvil.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "056bc110f54794f858cb5f2c17d8dea96171d4dc31cccaabc1e06923543b59b5"
    },
    file: "anvil.sf3",
    bytes: 186660,
    sha256: "9759f4f8e6f2e3d2e0d093cadb793e74f69756ebc6c1293a21a599b4af2cfc21",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 76,
    range: [
      60,
      62
    ],
    aliases: [
      "anvil",
      "incudine"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "bagpipe-g",
    name: "Doedelzak in G \xB7 Dubois\u2013Geris",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "De zak voert gelijkmatig lucht naar het dubbelriet van de melodiepijp. Twee apart opgenomen bourdonpijpen geven de lage doorlopende tonen.",
    source: {
      name: "FreePats \xB7 Doedelzak in G",
      url: "https://github.com/freepats/bagpipe/blob/496f2f6e82f226d650e270c0f0ad5febbebec249/Bagpipe%2020260806.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-bagpipe-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/bagpipe/496f2f6e82f226d650e270c0f0ad5febbebec249/LICENSE.txt",
      revision: "496f2f6e82f226d650e270c0f0ad5febbebec249",
      patchSha256: "e83006bad23f09d3294393fe66f9942cc91392e1fdea6daaf9721b2d723b152f"
    },
    file: "bagpipe-g.sf3",
    bytes: 1337278,
    sha256: "e5402e4c5268de77100ffdb6b7c94ba0b816ab47c21572a94b734ab5c033fccb",
    program: 109,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 113,
    range: [
      36,
      81
    ],
    melodyRange: [
      64,
      81
    ],
    defaultFor: 109,
    aliases: [
      "bagpipe in G",
      "doedelzak in G",
      "Gilles Sadowski",
      "bourdon"
    ],
    techniques: [
      "Melodiepijp",
      "Lage bourdon \xB7 G2",
      "Hoge bourdon \xB7 G3"
    ],
    pitch: "pitched",
    keys: [
      36,
      37,
      38,
      39,
      40,
      41,
      42,
      43,
      44,
      45,
      46,
      47,
      48,
      49,
      50,
      51,
      52,
      53,
      54,
      55,
      56,
      57,
      58,
      59,
      64,
      65,
      66,
      67,
      68,
      69,
      70,
      71,
      72,
      73,
      74,
      75,
      76,
      77,
      78,
      79,
      80,
      81
    ],
    onsetToleranceMs: 30
  },
  {
    id: "balafon",
    name: "Balafoon",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Houten staven klinken door slagen met traditionele mallets. Kalebassen vormen resonatoren en kleuren de klank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Balafon%20-%20Traditional%20Mallet.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "2e6e4b050494ab7eb65105736ee021c793ca1bf05731386cae75b8b874bbe8d3"
    },
    file: "balafon.sf3",
    bytes: 260808,
    sha256: "ce061921eada93b58fb044071fbf8b0b864dce8c5e98b5ec9df2baf2d4c9dac5",
    program: 12,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 38,
    range: [
      60,
      91
    ],
    aliases: [
      "balafon"
    ],
    techniques: [
      "Traditionele mallets"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "baritone-sax-eb",
    name: "Baritonsaxofoon in Es \xB7 Conn 1926",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk. De lange conische buis is bovenaan extra omgebogen en loopt onderaan via een ruime bocht uit op een wijde beker.",
    source: {
      name: "Karoryfer Samples \xB7 Bear Sax",
      url: "https://shop.karoryfer.com/pages/free-bear-sax",
      license: "CC0-1.0",
      licenseFile: "recordings/Karoryfer-Bear-Sax-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/karoryfer.bear-sax/7abb3c652525a15dfac80e1b5dfbba9964ee568f/LICENSE",
      recording: "E\xE9n Conn-baritonsaxofoon uit 1926, twee opgenomen dynamieken uit de originele solopartij.",
      revision: "7abb3c652525a15dfac80e1b5dfbba9964ee568f",
      patchSha256: "a6a2282ca5045d83377c6f3687e580975bc0051d05bea871e461b41e31062410"
    },
    file: "baritone-sax-eb.sf3",
    bytes: 7723584,
    sha256: "e40f69c13e7cdffc3f05a0b3bdb7148108bf52773685ff9d554d549804d59a39",
    program: 67,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 106,
    range: [
      37,
      68
    ],
    defaultFor: 67,
    aliases: [
      "baritonsax",
      "baritone sax",
      "baryton",
      "Eb baritone sax",
      "Conn"
    ],
    techniques: [
      "Aangehouden solotoon, zacht en luid"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "bass-clarinet-bb",
    name: "Basklarinet in Bes",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISbassclarinet.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "bass-clarinet-bb.sf3",
    bytes: 4149726,
    sha256: "c96e5bd7e59bc9381e62297b107cfd2b2bc96fe964459172461f8a3a85e847d9",
    program: 71,
    bankMSB: 115,
    bankLSB: 0,
    patchProgram: 71,
    range: [
      37,
      82
    ],
    aliases: [
      "bass clarinet"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "bass-drum-orchestral",
    name: "Grote trom \xB7 orkest",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Een zachte grote stok raakt een breed vel. De kast en het tweede vel geven een diepe klank met een lange laagfrequente staart.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Bass%20Drum%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "b612aa0afef74ce35ba390042a581c583a78f9328fba90c19ab64fbdb9c4802f"
    },
    file: "bass-drum-orchestral.sf3",
    bytes: 131412,
    sha256: "101f5f01d8eab67fee96a237228b390684fc278a415477758bd30d37cea59f62",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 59,
    range: [
      36,
      36
    ],
    aliases: [
      "orkestbasdrum",
      "concert bass drum"
    ],
    pitch: "unpitched",
    keys: [
      36
    ],
    oneShot: true,
    playbackKey: 36
  },
  {
    id: "bass-flute-c",
    name: "Basfluit in C",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISbassflute.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "bass-flute-c.sf3",
    bytes: 3115538,
    sha256: "4a719448f61d4b1b9a1e11ca9c711a072faf294c0a942cb5d5de5446ac33b32b",
    program: 73,
    bankMSB: 115,
    bankLSB: 0,
    patchProgram: 73,
    range: [
      48,
      84
    ],
    aliases: [
      "bass flute"
    ],
    techniques: [
      "aangehouden toon met vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "bass-trombone",
    name: "Bastrombone",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "Trillende lippen en een lange schuif, met ventielen voor het lage register.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISbasstrombone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "bass-trombone.sf3",
    bytes: 5637442,
    sha256: "96d13db9584407025a3026a83032367f4e859cf59a3ed16d81bd89fb609af56c",
    program: 57,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 57,
    range: [
      24,
      69
    ],
    aliases: [
      "bass trombone"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 80
  },
  {
    id: "bassoon",
    name: "Fagot",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Twee rietbladen trillen tegen elkaar en brengen de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISbassoon.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "bassoon.sf3",
    bytes: 3975142,
    sha256: "48fdcdeea56567d9f2284d1a8a4e7d24ce9cccd3d00d42d7a3a26f28844da689",
    program: 70,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 70,
    range: [
      34,
      74
    ],
    defaultFor: 70,
    aliases: [
      "bassoon"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "bell-tree",
    name: "Bellenboom",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok strijkt langs een reeks metalen bellen. De korte aanslagen overlappen terwijl de bellen uitklinken.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Bell%20Tree%20-%20Stroke.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "6a685d011b6f1524caeae404606f507aa8c1caf2024c79fdf3f3db648441e1e2"
    },
    file: "bell-tree.sf3",
    bytes: 347450,
    sha256: "f087c9bfeede397c44260471b20b298e9e0318bb212570279ebc0addde083d37",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 75,
    range: [
      60,
      64
    ],
    aliases: [
      "bell tree",
      "bell-tree sweep"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "bongos",
    name: "Bongo\u2019s",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Vingers slaan een hoog en een laag vel met open en gedempte accenten. Beide trommen hebben eigen opnamen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Bongos.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "2727f3eef5f57e79745316590292b8618ef9335c616bdde072b5a4a8fffb2e29"
    },
    file: "bongos.sf3",
    bytes: 364488,
    sha256: "092edd352ab62fc8bfc08001800d2c4fcb376ae9935efd3c987e3f67374d61d5",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 62,
    range: [
      60,
      65
    ],
    aliases: [
      "bongos"
    ],
    techniques: [
      "Open hoog \xB7 MIDI 60",
      "Open laag \xB7 MIDI 61",
      "Gedempte slagen en roffels"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "button-accordion-hohner",
    name: "Knopaccordeon \xB7 Hohner HN",
    family: "Vrije-rietblazers",
    category: "aerophone",
    excitation: "De balg stuurt lucht langs de vrije rieten. De knoppen kiezen welk riet klinkt; de continue luchtstroom draagt de toon.",
    source: {
      name: "Jeff Stauffer \xB7 FreePats",
      url: "https://freepats.zenvoid.org/Organ/accordion.html",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-Hohner-Accordion-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/button-accordion-HN/d70d16456fd99305d1c24c612b205ab38846eb0f/LICENSE.txt",
      recording: "Opgenomen door Jeff Stauffer, november 2023; voorbereid door michael02022.",
      revision: "d70d16456fd99305d1c24c612b205ab38846eb0f",
      patchSha256: "1f273b331061ca72e32321b3673fdff1c66d056a0877456f1ed1499781fec36c"
    },
    file: "button-accordion-hohner.sf3",
    bytes: 541542,
    sha256: "1262781b7bd7633a566c2b9fb50d9acb3e665028d0d86cb50a65ee496989791b",
    program: 21,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 101,
    range: [
      47,
      79
    ],
    defaultFor: 21,
    aliases: [
      "accordeon",
      "button accordion",
      "Hohner"
    ],
    techniques: [
      "Aangehouden toon met balg"
    ],
    pitch: "pitched",
    onsetToleranceMs: 60
  },
  {
    id: "cabasa",
    name: "Cabasa",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Kralen schuren over een geribbelde cilinder of worden in \xE9\xE9n korte beweging aangeslagen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Cabasa.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "338d32a0b389da1408841295e50e550934d9611a01303ba1b7a2b8cff7f31f92"
    },
    file: "cabasa.sf3",
    bytes: 41862,
    sha256: "3294da53b79b03d61b39a788fde2a2fea775ae224624c64644e65d9451fee594",
    program: 69,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 47,
    range: [
      60,
      61
    ],
    pitch: "unpitched",
    keys: [
      60,
      61
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "cajon",
    name: "Caj\xF3n",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "De handen slaan het houten voorblad. Een slag in het midden laat een lagere trilling horen dan een slag bij de rand.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Cajon.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "bdc522d0142a5ff1cc1f893f81e24b4b0061db84cbe515230bbf74ccb63f58af"
    },
    file: "cajon.sf3",
    bytes: 160366,
    sha256: "bdfc896f9240965d032a6e001d84255b1567d1d1815616b5adc1d1b1558cd8f5",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 50,
    range: [
      60,
      62
    ],
    aliases: [
      "cajon"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "cello-pizzicato",
    name: "Cello \xB7 pizzicato",
    family: "Strijkers",
    category: "chordophone",
    excitation: "Een vinger tokkelt de snaar. De aangeslagen snaar klinkt daarna uit.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MIScello.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "cello-pizzicato.sf3",
    bytes: 1862742,
    sha256: "a32022c8dcf5f49ba109ae1b58a3934a741f4a4840bbf19a15e64e3271fa4a7a",
    program: 45,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 42,
    range: [
      36,
      80
    ],
    aliases: [
      "cello"
    ],
    techniques: [
      "pizzicato"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 38,
    techniqueOf: "cello",
    technique: "pizzicato"
  },
  {
    id: "cello",
    name: "Cello \xB7 arco",
    family: "Strijkers",
    category: "chordophone",
    excitation: "De haren van de strijkstok brengen de snaar met herhaalde wrijving in trilling.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MIScello.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "cello.sf3",
    bytes: 4238078,
    sha256: "d07e5dbb685f129484e5d08f88f2b45ae15feede4508cda628512cd206ff917b",
    program: 42,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 42,
    range: [
      36,
      80
    ],
    defaultFor: 42,
    aliases: [
      "cello"
    ],
    techniques: [
      "arco"
    ],
    pitch: "pitched",
    onsetToleranceMs: 90
  },
  {
    id: "chamber-organ",
    name: "Kamerorgel \xB7 renaissance 8-voetsregister",
    family: "Toetsinstrumenten",
    category: "aerophone",
    excitation: "De toets opent de luchttoevoer naar een pijp. Het kleine orgel en het 8-voetsregister geven een minder massieve klank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Renaissance%20Organ%20-%208'.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "402a46530f4c2130c77f673667c40dff25f6adedd9e88f29fc2a38ff50ee598b"
    },
    file: "chamber-organ.sf3",
    bytes: 1606016,
    sha256: "ebcb368aa2f4f131d259f056f0e9af37266556daa741a33037a6594e9d00bdda",
    program: 19,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 15,
    range: [
      36,
      89
    ],
    aliases: [
      "renaissanceorgel",
      "chamber organ"
    ],
    techniques: [
      "8-voetsregister"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "clarinet-bb",
    name: "Klarinet in Bes",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISBbclarinet.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "clarinet-bb.sf3",
    bytes: 3825168,
    sha256: "79366b5290f8d4e5631ea6f1b69a8e77555eb81511296a382e7635794455f141",
    program: 71,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 71,
    range: [
      50,
      96
    ],
    defaultFor: 71,
    aliases: [
      "clarinet",
      "Bb klarinet"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "clarinet-eb",
    name: "Klarinet in Es",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISEbclarinet.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "clarinet-eb.sf3",
    bytes: 3413002,
    sha256: "2e8bcc0067c5d6cd42a8198451a6b6e5caeaf4cb778c8567a21965ce84853924",
    program: 71,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 71,
    range: [
      55,
      95
    ],
    aliases: [
      "Eb klarinet"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "clash-cymbals",
    name: "Paar bekkens \xB7 handbekkens",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Twee bekkens slaan tegen elkaar. Elke dynamische laag heeft een eigen mate van ruis en metaalresonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Clash%20Cymbals%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "6843b58894306a5feb219ffee35eea409c9d801cab1f6ef3691f8d08ef83ee5b"
    },
    file: "clash-cymbals.sf3",
    bytes: 427664,
    sha256: "413110b313cd8476346c561fc26fcbdca07cc7a742d2395fc263f5f98b01502d",
    program: 14,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 53,
    range: [
      60,
      62
    ],
    aliases: [
      "orkestbekkens",
      "crash cymbals"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "classical-nylon-guitar-pick",
    name: "Klassieke gitaar \xB7 nylon met plectrum",
    family: "Gitaar",
    category: "chordophone",
    excitation: "Een plectrum trekt de nylon snaar los. Afzonderlijke zachte en harde plectrumaanslagen houden het ritselende begin en de klankkast hoorbaar.",
    source: {
      name: "Meta Creative Audio \xB7 Meta Open Sound",
      url: "https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-nylon-guitar",
      license: "CC0-1.0",
      licenseFile: "recordings/Meta-Open-Sound-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      revision: "514c926efecdb3c7812bf00eedf8e5c8d61dd681"
    },
    file: "classical-nylon-guitar-pick.sf3",
    bytes: 5246310,
    sha256: "edbfc9ee5485194d5924ad753d8ac9dae5609b31b8d1902e00f1cb602b238fd0",
    program: 24,
    bankMSB: 117,
    bankLSB: 0,
    patchProgram: 27,
    range: [
      40,
      83
    ],
    aliases: [
      "nylongitaar plectrum",
      "nylon pick"
    ],
    techniques: [
      "plectrum"
    ],
    pitch: "pitched",
    techniqueOf: "classical-nylon-guitar",
    technique: "plectrum"
  },
  {
    id: "classical-nylon-guitar",
    name: "Klassieke gitaar \xB7 nylon",
    family: "Gitaar",
    category: "chordophone",
    excitation: "De vingers trekken de nylon snaren los. Het zachtere materiaal en de houten klankkast bepalen de ronde attack en natuurlijke uitdoving.",
    source: {
      name: "Meta Creative Audio \xB7 Meta Open Sound",
      url: "https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-nylon-guitar",
      license: "CC0-1.0",
      licenseFile: "recordings/Meta-Open-Sound-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      revision: "514c926efecdb3c7812bf00eedf8e5c8d61dd681"
    },
    file: "classical-nylon-guitar.sf3",
    bytes: 2444390,
    sha256: "e3674b90ffa2f862c7539ac9ef3ea370d441e8f7002927058f385c046dc4d801",
    program: 24,
    bankMSB: 117,
    bankLSB: 0,
    patchProgram: 24,
    range: [
      40,
      83
    ],
    defaultFor: 24,
    aliases: [
      "nylongitaar",
      "akoestische gitaar",
      "klassieke gitaar",
      "nylon string",
      "fingerstyle"
    ],
    techniques: [
      "vingeraanslag"
    ],
    pitch: "pitched"
  },
  {
    id: "claves",
    name: "Claves \xB7 houten stokken",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Twee harde houten stokken raken elkaar. De holle hand versterkt de korte resonante klik.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Claves.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "fb4487a8bd71f9fea599b1696dc37fb874d2fccd66e3ba193bcada13da3abddd"
    },
    file: "claves.sf3",
    bytes: 46536,
    sha256: "3b9654ad76818836cb526f070e53ad03d1e9033ae9f29dea284110be4a15e1c3",
    program: 115,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 46,
    range: [
      75,
      75
    ],
    pitch: "unpitched",
    keys: [
      75
    ],
    oneShot: true,
    playbackKey: 75
  },
  {
    id: "concert-harp",
    name: "Pedaalharp",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "De vingers tokkelen de snaren. Voetpedalen veranderen de toonhoogte per toonklasse. De aanslag trekt weg in de klankkast.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Composite%20Chordophones/Concert%20Harp.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "7d202064c7d264edfc14a0d2d0a56e47c7689c0c5eb485bec677bd7281d643e7"
    },
    file: "concert-harp.sf3",
    bytes: 3213160,
    sha256: "a8460a1901875d0aff621d194ca5036a6028baf3135027ce35be8913f8fcd8ab",
    program: 46,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 0,
    range: [
      28,
      102
    ],
    defaultFor: 46,
    aliases: [
      "concertharp",
      "concert harp",
      "pedal harp"
    ],
    techniques: [
      "Normale vingerpluk"
    ],
    pitch: "pitched"
  },
  {
    id: "conga",
    name: "Conga",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De hand raakt vel, rand of centrum. De normale en gedempte slagen geven verschillende transi\xEBnten en resonanties.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Conga.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "57b2084d40e10964bbe2eee886f9dda56da57bb0f7ee477671d34fd452f8f3cc"
    },
    file: "conga.sf3",
    bytes: 70770,
    sha256: "5ec648dfff7d72b5a9e359a386996554393d2718a645834e182e0d9c79e88e14",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 63,
    range: [
      62,
      63
    ],
    aliases: [
      "tumbadora"
    ],
    techniques: [
      "Open \xB7 MIDI 63",
      "Gedempt \xB7 MIDI 62"
    ],
    pitch: "unpitched",
    keys: [
      62,
      63
    ],
    oneShot: true,
    playbackKey: 63
  },
  {
    id: "contrabass-tuba-c",
    name: "Contrabastuba in C",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "De lippen trillen in een mondstuk. De lengte van de luchtkolom bepaalt de boventonen.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MIStuba.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "contrabass-tuba-c.sf3",
    bytes: 2768692,
    sha256: "484cbe958cc082e9b6307207354e65d82ea7c553397b17eb1467cd0b99c25cf7",
    program: 58,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 58,
    range: [
      24,
      60
    ],
    defaultFor: 58,
    aliases: [
      "CC tuba",
      "C tuba",
      "contrabas tuba"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 80
  },
  {
    id: "cowbell",
    name: "Koebel",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok raakt het metaal van de koebel. Open en gedempte aanslagen laten verschillende boventonen doorklinken.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Cowbells.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "ec0033776608ddeeeaaa678e4782609c5f5b34104dc387285ebfe3185ca58702"
    },
    file: "cowbell.sf3",
    bytes: 101068,
    sha256: "50691ce912d97f7c5dac0bae0651d43de643589fd56bccaa4d5cec42bc79dda4",
    program: 113,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 57,
    range: [
      60,
      62
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "dan-tranh",
    name: "\u0110\xE0n tranh",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "Een Vietnamese citer met verplaatsbare bruggen. Een plectrum geeft een scherpe aanzet. De snaar resoneert daarna vrij.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Dan%20Tranh%20-%20Normal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "015fb028e7b7e4ab3357c6ada79ec20c77370864327b932788d616dba2e4875c"
    },
    file: "dan-tranh.sf3",
    bytes: 1126762,
    sha256: "30f5800138c91aec7640a4da5b871296a19cdb64c88ac76f22b3a78d400e7015",
    program: 107,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 3,
    range: [
      47,
      84
    ],
    aliases: [
      "dan tranh",
      "Vietnamese citer"
    ],
    techniques: [
      "Normaal getokkeld"
    ],
    pitch: "pitched"
  },
  {
    id: "darbuka",
    name: "Darbuka",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De vingers slaan het vel van een bekertrom. Een slag in het midden geeft de lage toon, bij de rand klinkt een heldere tik.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Darbuka.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "faba0c3685d770793bd19620e00fb4fb677431eb7f98a830c7ad3048ea537b2c"
    },
    file: "darbuka.sf3",
    bytes: 124212,
    sha256: "8cccb3820840f00f2346af97a09c67445650f62df4000a0f1692f3f847ec791c",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 64,
    range: [
      60,
      64
    ],
    aliases: [
      "doumbek",
      "darbouka"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "didgeridoo",
    name: "Didgeridoo",
    family: "Blaasinstrumenten",
    category: "aerophone",
    excitation: "De lippen laten de luchtkolom in een open pijp trillen. Een aangehouden grondtoon draagt de boventonen die tong en mond kleuren.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Lip%20Aerophones/Didgeridoo.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "8b2598e44d8bd7704b21b25a4fc2cec049c548c4ed87124b074a6a0d429f7cd7"
    },
    file: "didgeridoo.sf3",
    bytes: 338844,
    sha256: "8651a170384ac7231e4c99b0b0e8d5be1e4650853fd2bdc03cdb66d7fc91770a",
    program: 109,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 25,
    range: [
      60,
      71
    ],
    techniques: [
      "Aangehouden grondtoon \xB7 MIDI 68\u201370",
      "Korte grondtoon \xB7 MIDI 67",
      "Klap op de pijp \xB7 MIDI 71"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      67,
      68,
      69,
      70,
      71
    ],
    oneShot: true,
    playbackKey: 68
  },
  {
    id: "double-bass-pizzicato",
    name: "Contrabas \xB7 pizzicato",
    family: "Strijkers",
    category: "chordophone",
    excitation: "Een vinger tokkelt de snaar. De aangeslagen snaar klinkt daarna uit.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISdoublebass.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "double-bass-pizzicato.sf3",
    bytes: 2858716,
    sha256: "71d2ccc92186cb742946156e53fa6c31a0716ea5f90a640e6ab1d5697e2bc1f6",
    program: 45,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 43,
    range: [
      28,
      67
    ],
    aliases: [
      "contrabas"
    ],
    techniques: [
      "pizzicato"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 38,
    techniqueOf: "double-bass",
    technique: "pizzicato"
  },
  {
    id: "double-bass",
    name: "Contrabas \xB7 arco",
    family: "Strijkers",
    category: "chordophone",
    excitation: "De haren van de strijkstok brengen de snaar met herhaalde wrijving in trilling.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISdoublebass.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "double-bass.sf3",
    bytes: 4370238,
    sha256: "f5ad966aa73509620447322482ed844e0ed0c036a7c204a7cf06243cd3162739",
    program: 43,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 43,
    range: [
      28,
      67
    ],
    defaultFor: 43,
    aliases: [
      "contrabas"
    ],
    techniques: [
      "arco"
    ],
    pitch: "pitched",
    onsetToleranceMs: 90
  },
  {
    id: "electric-bass-jazz",
    name: "Squier Jazz Bass \xB7 vingers",
    family: "Basgitaren",
    category: "chordophone",
    excitation: "Een getokkelde metalen snaar verandert het magnetische veld van de elementen. De opgenomen aanslag en uitklank verschillen per speelwijze.",
    source: {
      name: "Karoryfer Samples",
      url: "https://shop.karoryfer.com/pages/free-growlybass",
      license: "CC0-1.0",
      licenseFile: "recordings/Karoryfer-Growlybass-CC0.txt",
      commit: "4f483268fc66b5a6d5781d421c0d11b8d08d3fc6",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499"
    },
    file: "electric-bass-jazz.sf3",
    bytes: 1642248,
    sha256: "0ecf72c3c7396557c082ea7c87b1dfddcf32929054aaa6c93ba671b61eaef3b0",
    program: 33,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 33,
    range: [
      28,
      47
    ],
    defaultFor: 33,
    techniques: [
      "vingeraanslag"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 35
  },
  {
    id: "electric-bass-rbx-pick",
    name: "Yamaha RBX \xB7 plectrum",
    family: "Basgitaren",
    category: "chordophone",
    excitation: "Een getokkelde metalen snaar verandert het magnetische veld van de elementen. De opgenomen aanslag en uitklank verschillen per speelwijze.",
    source: {
      name: "Andrea Biasior \xB7 FreePats",
      url: "https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-YR-CC0.txt",
      commit: "8dcb7ea9116f417273ef8c030d15e7b3aa654301",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499"
    },
    file: "electric-bass-rbx-pick.sf3",
    bytes: 431926,
    sha256: "ee9c2ec68cde1592983e363232c3171f308e7e2591a62fd1503c2751e8744d7e",
    program: 34,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 34,
    range: [
      28,
      42
    ],
    defaultFor: 34,
    techniques: [
      "plectrumaanslag"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 35
  },
  {
    id: "electric-bass-rbx",
    name: "Yamaha RBX \xB7 vingers",
    family: "Basgitaren",
    category: "chordophone",
    excitation: "Een getokkelde metalen snaar verandert het magnetische veld van de elementen. De opgenomen aanslag en uitklank verschillen per speelwijze.",
    source: {
      name: "Andrea Biasior \xB7 FreePats",
      url: "https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-YR-CC0.txt",
      commit: "8dcb7ea9116f417273ef8c030d15e7b3aa654301",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499"
    },
    file: "electric-bass-rbx.sf3",
    bytes: 472488,
    sha256: "56c0f25ef2c41f50cbca87e7fb735b5c9f4cd41a57d49587ccddba9f4fed2364",
    program: 33,
    bankMSB: 115,
    bankLSB: 0,
    patchProgram: 33,
    range: [
      28,
      41
    ],
    techniques: [
      "vingeraanslag"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 35
  },
  {
    id: "electric-guitar-fsbs-clean",
    name: "Elektrische gitaar \xB7 Fender FSBS clean",
    family: "Gitaar",
    category: "chordophone",
    excitation: "Een snaaraanslag brengt de stalen snaren in trilling. Het brugelement vangt de snaartrilling op en een versterker bewaart de heldere, schone klank.",
    source: {
      name: "FreePats \xB7 FSBS elektrisch clean",
      url: "https://github.com/freepats/electric-guitar-FSBS-clean/blob/192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91/EGuitarFSBS-clean%20bridge%2020260807.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-electric-guitar-FSBS-clean-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/electric-guitar-FSBS-clean/192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91/LICENSE.txt",
      revision: "192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91",
      patchSha256: "d1c5f7bdb688a4968aa8861b21dec9115f2ce37a8399b414222c4a732df0557b"
    },
    file: "electric-guitar-fsbs-clean.sf3",
    bytes: 987248,
    sha256: "bf1d87fa58b1b378f433aeec75cd0747424be4008ca179c0ab4a47539ff2e7eb",
    program: 27,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 109,
    range: [
      35,
      86
    ],
    defaultFor: 27,
    aliases: [
      "clean electric guitar",
      "schone elektrische gitaar",
      "bridge pickup"
    ],
    techniques: [
      "Normale snaaraanslag \xB7 twee dynamieklagen"
    ],
    pitch: "pitched"
  },
  {
    id: "electric-guitar-fsbs-distortion-1",
    name: "Elektrische gitaar \xB7 Fender FSBS distortion 1",
    family: "Gitaar",
    category: "chordophone",
    excitation: "Het brugelement vangt de trillende stalen snaar op. De eerste versterker- en effectketen van FreePats vervormt de golfvorm en verandert de boventonen.",
    source: {
      name: "FreePats \xB7 FSBS elektrisch distortion 1",
      url: "https://github.com/freepats/electric-guitar-FSBS-dist1/blob/bbae17f0ad16f5edd7ec22178d181f3e3f6696fa/EGuitarFSBS-dist1%20bridge%2020220911.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-electric-guitar-FSBS-dist1-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/electric-guitar-FSBS-dist1/bbae17f0ad16f5edd7ec22178d181f3e3f6696fa/LICENSE.txt",
      revision: "bbae17f0ad16f5edd7ec22178d181f3e3f6696fa",
      patchSha256: "a3b2c45b6d80c5add4e6a9cd1895056e8bdf6adb820e908b974444dc676ab305"
    },
    file: "electric-guitar-fsbs-distortion-1.sf3",
    bytes: 2056162,
    sha256: "3ffed7ec97693ebbae5ad3c9944317922ec9bd507fd46768daee6e65d4710857",
    program: 30,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 111,
    range: [
      35,
      86
    ],
    aliases: [
      "distorted electric guitar",
      "distortion 1",
      "rockgitaar"
    ],
    techniques: [
      "Normale snaaraanslag \xB7 twee dynamieklagen"
    ],
    pitch: "pitched"
  },
  {
    id: "electric-guitar-fsbs-distortion-2",
    name: "Elektrische gitaar \xB7 Fender FSBS distortion 2",
    family: "Gitaar",
    category: "chordophone",
    excitation: "De tweede versterker- en effectketen van FreePats verandert de elektrische golfvorm uit het brugelement. Zo blijven de andere vervorming en uitklank behouden.",
    source: {
      name: "FreePats \xB7 FSBS elektrisch distortion 2",
      url: "https://github.com/freepats/electric-guitar-FSBS-dist2/blob/21261b8bcb02d1cbf52dc02f1b1636df52d4a947/EGuitarFSBS-dist2%20bridge%2020220911.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-electric-guitar-FSBS-dist2-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/electric-guitar-FSBS-dist2/21261b8bcb02d1cbf52dc02f1b1636df52d4a947/LICENSE.txt",
      revision: "21261b8bcb02d1cbf52dc02f1b1636df52d4a947",
      patchSha256: "746b36690f1d4a0e8d4dcc3ab8c7880998b313fa46d060e12671d208e639c754"
    },
    file: "electric-guitar-fsbs-distortion-2.sf3",
    bytes: 2427854,
    sha256: "96a415663aaef4288ad2798026e99bea490c7f7099734ff884a95e71beb66e34",
    program: 30,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 112,
    range: [
      35,
      86
    ],
    defaultFor: 30,
    aliases: [
      "distortion guitar",
      "distortion 2",
      "distortiongitaar"
    ],
    techniques: [
      "Normale snaaraanslag \xB7 twee dynamieklagen"
    ],
    pitch: "pitched"
  },
  {
    id: "electric-guitar-fsbs-jazz",
    name: "Elektrische gitaar \xB7 Fender FSBS jazz",
    family: "Gitaar",
    category: "chordophone",
    excitation: "De elektrisch versterkte snaartrilling komt uit het brugelement. De door FreePats vastgelegde jazzversterkerklank heeft een rondere aanzet en uitklank.",
    source: {
      name: "FreePats \xB7 FSBS elektrisch jazz",
      url: "https://github.com/freepats/electric-guitar-FSBS-jazz/blob/9a5430a220725ee26f272f62de1381de8da982ed/EGuitarFSBS-jazz%20bridge%2020260807.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-electric-guitar-FSBS-jazz-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/electric-guitar-FSBS-jazz/9a5430a220725ee26f272f62de1381de8da982ed/LICENSE.txt",
      revision: "9a5430a220725ee26f272f62de1381de8da982ed",
      patchSha256: "c044148c0fbd89c6a9fb9efa4a83f94c4f026721f7910993d2684a056f092e2e"
    },
    file: "electric-guitar-fsbs-jazz.sf3",
    bytes: 1077906,
    sha256: "64e97ba4779694bd7b559b7ee6913e4c1d1d8217e8bf493a65bae3f4e4e6f2c2",
    program: 26,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 110,
    range: [
      35,
      86
    ],
    defaultFor: 26,
    aliases: [
      "jazz electric guitar",
      "jazzgitaar",
      "elektrische jazzgitaar"
    ],
    techniques: [
      "Normale snaaraanslag \xB7 twee dynamieklagen"
    ],
    pitch: "pitched"
  },
  {
    id: "finger-cymbals",
    name: "Vingerbekkens",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Twee kleine metalen bekkens raken elkaar. De toon klinkt lang uit wanneer de vingers de randen vrijlaten.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Finger%20Cymbals.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "438389800d64d86acd8ef7052f2b5b0c94540f9bc5e38609df68e6a67e2c7e10"
    },
    file: "finger-cymbals.sf3",
    bytes: 79334,
    sha256: "e36f7de71b695e8f7db44b3a8b4739c690512463cc7186c4a015339a901e615e",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 71,
    range: [
      60,
      60
    ],
    aliases: [
      "finger cymbals",
      "zills",
      "zils"
    ],
    pitch: "unpitched",
    keys: [
      60
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "flexatone",
    name: "Flexatone",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Twee balletjes slaan tegen een buigzame metalen plaat. Duimdruk versnelt of vertraagt de toonhoogtebeweging in de opname.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Flexatone.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "5b05d35566ba11aa0ef5b01937df99802529abae9ab7919d84e7a467203f5450"
    },
    file: "flexatone.sf3",
    bytes: 547692,
    sha256: "fe1edb94e923175e6e45db06068536b3acbf7091f12f445734b25b8cace45d88",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 78,
    range: [
      60,
      67
    ],
    aliases: [
      "flexaton",
      "flexitone"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65,
      66,
      67
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "flute-c-vibrato",
    name: "Dwarsfluit in C \xB7 vibrato",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISflute.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "flute-c-vibrato.sf3",
    bytes: 3599346,
    sha256: "d8932929908ab87cbb49a6a903bcd087d0adf833ca704ad13a16abaa327d94be",
    program: 73,
    bankMSB: 116,
    bankLSB: 0,
    patchProgram: 73,
    range: [
      59,
      97
    ],
    techniques: [
      "vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65,
    techniqueOf: "flute-c",
    technique: "vibrato"
  },
  {
    id: "flute-c",
    name: "Dwarsfluit in C",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISflute.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "flute-c.sf3",
    bytes: 3350410,
    sha256: "3b2f613bdf59eb5043215329d9c1706f27e781a9b0c011eb723563d0ccc4f2a6",
    program: 73,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 73,
    range: [
      59,
      97
    ],
    defaultFor: 73,
    aliases: [
      "fluit",
      "flute"
    ],
    techniques: [
      "aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "fm-clavisynth",
    name: "FM-klavecimbelsynth \xB7 Yamaha TX81Z",
    family: "Elektrofonen",
    category: "electrophone",
    excitation: "FM-operatoren geven een kort, helder tokkelachtig spectrum. Het originele apparaat is bij verschillende toetskrachten opgenomen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Electrophones/TX81Z%20-%20Clavisynth.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "cc590ebc43b88b2f873dab2510a8291f3c28f91a1f9839cc318c047be7f0b907"
    },
    file: "fm-clavisynth.sf3",
    bytes: 3344226,
    sha256: "866d5cf84c32bafb09baf81e6dd097cc954324d31709c5f3f05c572acb65d630",
    program: 7,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 29,
    range: [
      36,
      109
    ],
    aliases: [
      "Clavisynth"
    ],
    pitch: "pitched"
  },
  {
    id: "fm-electric-piano",
    name: "FM-elektrische piano \xB7 Yamaha TX81Z",
    family: "Elektrofonen",
    category: "electrophone",
    excitation: "Digitale fase- en frequentiemodulatie vormt de toon. De opgenomen aanslagsterkten veranderen het heldere aanslagcomponent en de uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Electrophones/TX81Z%20-%20FM%20Piano.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "67eabcd528859b18a20d1bb4e3e0bae6024f64d7d269dc8d60876514ab5024e5"
    },
    file: "fm-electric-piano.sf3",
    bytes: 4321010,
    sha256: "06fc7120f571188ee7465aebf55e94fe1d8457df175ddf8de217c83d1a3c006f",
    program: 5,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 28,
    range: [
      12,
      97
    ],
    defaultFor: 5,
    aliases: [
      "FM piano",
      "vieroperator-FM"
    ],
    pitch: "pitched"
  },
  {
    id: "fm-piano-1",
    name: "FM-piano 1 \xB7 Yamaha TX81Z",
    family: "Elektrofonen",
    category: "electrophone",
    excitation: "De preset Piano 1 van de digitale TX81Z gebruikt vier FM-operatoren. De verschillende aanslagsterkten komen uit diezelfde preset.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Electrophones/TX81Z%20-%20Piano%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "b21f1d06595309f89987076882729b6a17c776fe2768b60b2054191983ec73b6"
    },
    file: "fm-piano-1.sf3",
    bytes: 3518658,
    sha256: "755dfc913992b702747763cf954eeb4403c196ec5239077bc7fac2304ad75197",
    program: 5,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 30,
    range: [
      24,
      109
    ],
    pitch: "pitched"
  },
  {
    id: "frame-drum",
    name: "Lijsttrom",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Vingertop en hand raken het vel van een ondiep raam. De aanslagplaats verandert lage resonantie en boventonen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Frame%20Drum.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "13173bcc33785f17a11d743286376d701aed1beaa2b0cd8a2f5fd629de0b6e0f"
    },
    file: "frame-drum.sf3",
    bytes: 223226,
    sha256: "32aa289bcb50fbeb974d88fd066998d78ff0cdd6352dd1bcd328ee9681ebbb4f",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 65,
    range: [
      60,
      65
    ],
    aliases: [
      "frame drum"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "french-horn-f",
    name: "Hoorn in F",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "De lippen trillen in een mondstuk. De lengte van de luchtkolom bepaalt de boventonen.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISFrenchhorn.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "french-horn-f.sf3",
    bytes: 3239264,
    sha256: "6bdc8be16bf3fd2112c467365f48ae5183f7a78a7254564c38e6e1740f158ed2",
    program: 60,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 60,
    range: [
      34,
      77
    ],
    defaultFor: 60,
    aliases: [
      "French horn",
      "walthoorn"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 80
  },
  {
    id: "glockenspiel",
    name: "Klokkenspel",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Harde mallets slaan kleine metalen staven aan. De heldere boventonen en de metalen uitklank blijven hoorbaar.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Glockenspiel.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "3976ea1a3d5f145b8ee1ba051f224671bc0b1bd980c07248b017a219db48673c"
    },
    file: "glockenspiel.sf3",
    bytes: 1081690,
    sha256: "f2193ce236c04f65e368343aabad653bf9c74cdb7bd5777eda9aa04a5a887da8",
    program: 9,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 35,
    range: [
      79,
      109
    ],
    defaultFor: 9,
    aliases: [
      "glockenspiel"
    ],
    techniques: [
      "Enkele aanslag met mallet"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "gong",
    name: "Gong",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een mallet raakt een hangende metalen schijf. De metaaltrilling heeft een lange, zich ontwikkelende uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Gong%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "fa917b3389bfd2bbcfaec7ecbc5882f5db9b56e33b954f849622b02c58568e52"
    },
    file: "gong.sf3",
    bytes: 421062,
    sha256: "2359cae15afe854740362ee30095dc6ca5471116714d935d6af87e54990664b6",
    program: 14,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 51,
    range: [
      60,
      60
    ],
    pitch: "unpitched",
    keys: [
      60
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "grand-piano-kawai",
    name: "Vleugel \xB7 Kawai",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Een vleugel waarvan de vilten hamers de horizontale snaren aanslaan. Zachte en harde opnamen bewaren het verschil in klankkleur.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Grand%20Piano%2C%20Kawai.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "b1d4cce59495b2126db043cfc9d8256313795677a5ceda4c24cdb9acaa379488"
    },
    file: "grand-piano-kawai.sf3",
    bytes: 12347884,
    sha256: "812b31f33d48a9f437099779fd0ad6183d51ef30d5e781c8d6c4b7145923c0a9",
    program: 0,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 7,
    range: [
      21,
      108
    ],
    aliases: [
      "Kawai grand"
    ],
    pitch: "pitched"
  },
  {
    id: "grand-piano-steinway-b",
    name: "Vleugel \xB7 Steinway B",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "De toets beweegt een vilten hamer. Een sterkere aanslag brengt meer boventonen naar voren en de snaren blijven daarna resoneren.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "4cccb40dbbb16742a3308f5c96286e41eb7e2d51c4ad4b8a3418292c4c6b49e3"
    },
    file: "grand-piano-steinway-b.sf3",
    bytes: 11374462,
    sha256: "11597d1877ed06b63ebbc56b29ad11ef9c8c2e5fdc388dbe2824b9fcdb55694b",
    program: 0,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 6,
    range: [
      21,
      108
    ],
    defaultFor: 0,
    aliases: [
      "vleugelpiano",
      "concertvleugel",
      "Steinway"
    ],
    pitch: "pitched"
  },
  {
    id: "guiro",
    name: "G\xFCiro",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok schraapt langs groeven in de klankhuls. De snelheid verandert het patroon van het schrapende geluid.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Guiro.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "cfa34ee498aec3da0085529c89a663cb7ca04bacd0479a9c842373ea9bbb882c"
    },
    file: "guiro.sf3",
    bytes: 109102,
    sha256: "205afdefb65ceed329f1d0f30a619be50ccc7ab453e1b908a3d610ba7a4476bd",
    program: 115,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 48,
    range: [
      60,
      63
    ],
    aliases: [
      "guiro"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "guitar-banjo-sx",
    name: "Gitaarbanjo \xB7 SX zessnarig",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "Zes snaren brengen via de kam een gespannen banjovel in trilling. De tokkel geeft een korte, heldere aanslag en het vel versterkt de uitklank.",
    source: {
      name: "itsclipping \xB7 Ganjo",
      url: "https://github.com/sfzinstruments/ganjo/blob/ccff5cd5cd3b513873a48994c07724d9d3c39e1c/ganjo.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Itsclipping-Ganjo-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/ganjo/ccff5cd5cd3b513873a48994c07724d9d3c39e1c/LICENSE.md",
      recording: "SX zessnarige gitaarbanjo",
      revision: "ccff5cd5cd3b513873a48994c07724d9d3c39e1c",
      patchSha256: "9717cacbd1f12c55233b5edc85d10fad02229b231b7bd3188c4e7bf5227f3214"
    },
    file: "guitar-banjo-sx.sf3",
    bytes: 385002,
    sha256: "6be1f8eca820b6ecca8244d1cdd723f38e10225a0cfea72a2ed5a8f403714aa7",
    program: 105,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 114,
    range: [
      38,
      72
    ],
    aliases: [
      "guitar banjo",
      "guitjo",
      "ganjo",
      "six-string banjo",
      "banjogitaar"
    ],
    techniques: [
      "Losse getokkelde aanslagen"
    ],
    pitch: "pitched"
  },
  {
    id: "hand-chimes",
    name: "Handchimes",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Een klepel raakt de buis en geeft een langdurig uitklinkende, vrijwel zuivere toon.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Hand%20Chimes.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "dd2d6363ae0a617b72054f29ef4d10743e0b40f02601604668fef92a44c6aa35"
    },
    file: "hand-chimes.sf3",
    bytes: 431128,
    sha256: "f4635bb02d623b1c5c87217a35f8076b0ad922b7a8284c55e0f10b2f52b75e2f",
    program: 14,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 37,
    range: [
      60,
      97
    ],
    aliases: [
      "hand chimes"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "hand-claps",
    name: "Handgeklap",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Handpalmen raken elkaar met een korte, brede transi\xEBnt. De opgenomen aanslagen bevatten verschillende sterktes.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Claps.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "d06bed8168a4960d5482a0a14eafa6814c1cb695908ed7859ebea6aeb031cc67"
    },
    file: "hand-claps.sf3",
    bytes: 47720,
    sha256: "42ca92250ff849f0ae0917a90ead4da94dc3a6b776657bc8194b0085ff8182f2",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 70,
    range: [
      39,
      40
    ],
    aliases: [
      "handclap",
      "claps",
      "hand claps"
    ],
    pitch: "unpitched",
    keys: [
      39,
      40
    ],
    oneShot: true,
    playbackKey: 39
  },
  {
    id: "harmonica-chromatic",
    name: "Mondharmonica \xB7 chromatisch",
    family: "Vrije-rietblazers",
    category: "aerophone",
    excitation: "In- en uitademen brengt vrije metalen rieten in trilling. Een schuif selecteert het tweede stel rieten voor halve tonen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Free%20Aerophones/Harmonica-Hohner-Super64%20-%20Normal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "511d2267c1d7ee599b1e02f6632f86098a39fa1466fa1e1f5f0df0f60f90490d"
    },
    file: "harmonica-chromatic.sf3",
    bytes: 1049880,
    sha256: "e52b1f989d99786a0f89b6d56f7aa627e347450d0ab0e50cf1a6af162b5ccc13",
    program: 22,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 22,
    range: [
      48,
      97
    ],
    defaultFor: 22,
    aliases: [
      "chromatische mondharmonica",
      "Hohner Super 64"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "harmonica-diatonic-c",
    name: "Mondharmonica \xB7 diatonisch in C",
    family: "Vrije-rietblazers",
    category: "aerophone",
    excitation: "Blazen en zuigen activeren afzonderlijke vrije rieten in Richterstemming in C. De normale aanzet is opgenomen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Free%20Aerophones/Harmonica-Hohner-Special20-C%20-%20Normal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "06caf9eb93bf14997ba202911147de1cec52b613e76e069fd317085192157d02"
    },
    file: "harmonica-diatonic-c.sf3",
    bytes: 713556,
    sha256: "8c4dc0d56a2d695e2f966555f25cd2aaaf06eb5d33e20a04f9903daa32383862",
    program: 22,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 23,
    range: [
      60,
      97
    ],
    aliases: [
      "bluesharp C",
      "Hohner Special 20 C"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "harmonica-diatonic-f",
    name: "Mondharmonica \xB7 diatonisch in F",
    family: "Vrije-rietblazers",
    category: "aerophone",
    excitation: "Vrije metalen rieten klinken door in- of uitademen. De Richterstemming in F gebruikt een eigen instrument en opnamen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Free%20Aerophones/Harmonica-Hohner-Special20-F%20-%20Normal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "2a11a9925d10e25e932ca64333ebfe3640338088512ce0370e86e4832e77c9ae"
    },
    file: "harmonica-diatonic-f.sf3",
    bytes: 827752,
    sha256: "cfce8ab705de7bcccfd0e476588d66c75af1022a7c224721776389ea96cca9e9",
    program: 22,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 24,
    range: [
      65,
      97
    ],
    aliases: [
      "bluesharp F",
      "Hohner Special 20 F"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "harpsichord-english",
    name: "Klavecimbel \xB7 Engels",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "De toets laat een plectrum een snaar raken. Het normale register gebruikt de opgenomen Engelse bouw en resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Harpsichord%2C%20English%20-%20Normal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "72a493a9e96a5ede3437c153360a38d0ab9b8dc0b1654dd3b6699507737034f4"
    },
    file: "harpsichord-english.sf3",
    bytes: 945920,
    sha256: "ab3b2911e729548b2bb33ef960504d1a5afcd33744ddc62f740466ec84f9f1f1",
    program: 6,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 12,
    range: [
      34,
      89
    ],
    pitch: "pitched"
  },
  {
    id: "harpsichord-flemish",
    name: "Klavecimbel \xB7 Vlaams 8-voetsregister",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Een toets tokkelt de snaar via de springer. Het 8-voetsregister klinkt op de gewone toonhoogte.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Harpsichord%2C%20Flemish%20-%208'.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "4bad275f70895fe9b44a629eb7c1acb36491b467ce061f09557ec740b72b5a14"
    },
    file: "harpsichord-flemish.sf3",
    bytes: 1158476,
    sha256: "634b0792452db6b52acfba21db5cfe10fc601c3455d050022f195a3a2a2aed25",
    program: 6,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 13,
    range: [
      29,
      84
    ],
    pitch: "pitched"
  },
  {
    id: "harpsichord-french",
    name: "Klavecimbel \xB7 Frans",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Een toets licht een springer op die de snaar tokkelt. De snaren geven de kenmerkende directe aanslag van dit Franse instrument.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Harpsichord%2C%20French.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "3b5fe793fd513e48475ea54519d8f480eb6744baeef57f581b9cbb61dbb0410e"
    },
    file: "harpsichord-french.sf3",
    bytes: 1610978,
    sha256: "cd0ef2e659342c2be684516abd70a0e3bef58c16bb9f7304738499b751af2840",
    program: 6,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 11,
    range: [
      24,
      84
    ],
    pitch: "pitched"
  },
  {
    id: "harpsichord-italian",
    name: "Klavecimbel \xB7 Italiaans",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Bij een toetsdruk tokkelt een plectrum de snaar. De klank krijgt een heldere aanslag met weinig dynamisch verschil door toetskracht.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Harpsichord%2C%20Italian.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "f83b4ae3c8798d04ac2e079e534abd7aaa2150243c33d36472c535cb9b408cc1"
    },
    file: "harpsichord-italian.sf3",
    bytes: 1925436,
    sha256: "25ef4eb16bff8d91891e070bd3d97ff45adc50dd2b739e60ea840e009734a22e",
    program: 6,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 10,
    range: [
      29,
      84
    ],
    defaultFor: 6,
    aliases: [
      "clavecimbel",
      "harpsichord",
      "klavecimbel"
    ],
    pitch: "pitched"
  },
  {
    id: "hi-hat",
    name: "Hi-hat",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "De voet opent of sluit de twee bekkens. Een stokaanzet klinkt kort gesloten en langer wanneer de bekkens openstaan.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Hi-Hat%20Cymbal.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "7eaca69ef812f765df37c2bff68f7776e5205e1c993b91ff11e3f6291f588081"
    },
    file: "hi-hat.sf3",
    bytes: 195744,
    sha256: "b1c9ff8d4251acf3ca05215109efa0d1874576bbdf820e0591a6abca425c45ec",
    program: 119,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 55,
    range: [
      42,
      46
    ],
    pitch: "unpitched",
    keys: [
      42,
      43,
      44,
      45,
      46
    ],
    oneShot: true,
    playbackKey: 42
  },
  {
    id: "hohner-pianet-t",
    name: "Elektrische piano \xB7 Hohner Pianet T",
    family: "Elektromechanische toetsen",
    category: "electrophone",
    excitation: "Kleefkussentjes trekken elk een metalen tong omhoog. Wanneer die loskomt, zet de trillende tong via een elektromagnetische pickup zijn klank om in een elektrisch signaal.",
    source: {
      name: "Greg Sullivan \xB7 kinwie",
      url: "https://github.com/sfzinstruments/GregSullivan.E-Pianos/blob/8c3e581acda3594b553948ff0222d4f84a698376/Pianet%20T/Pianet%20T.sfz",
      license: "CC-BY-3.0",
      licenseFile: "recordings/Greg-Sullivan-E-Pianos-CC-BY-3.txt",
      licenseSha256: "e6bc9e9c474700b708f568bac9e5a8a9bcb2b1dad53442f5ba449fcb848b8e76",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/GregSullivan.E-Pianos/8c3e581acda3594b553948ff0222d4f84a698376/LICENSE",
      attribution: "E-Pianos by Greg Sullivan, SFZ mapping by kinwie. CC BY 3.0 Unported, https://creativecommons.org/licenses/by/3.0/. Guitarist Companion adapted attack alignment, levels and SF3 encoding.",
      revision: "8c3e581acda3594b553948ff0222d4f84a698376",
      patchSha256: "b2e19dade862de8b8f7c6b9e184ace232714df8692368d5c4de07b75531ca86e"
    },
    file: "hohner-pianet-t.sf3",
    bytes: 1915816,
    sha256: "2e5ce910e2b74b2fda07deaea1bcde853600278ef29cd12d4d834971e68758cc",
    program: 4,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 104,
    range: [
      29,
      88
    ],
    aliases: [
      "Pianet",
      "plucked reed"
    ],
    pitch: "pitched"
  },
  {
    id: "kalimba-ke",
    name: "Kalimba \xB7 Kenia",
    family: "Tokkelidiofonen",
    category: "idiophone",
    excitation: "De duimen plukken metalen tongen boven een klankbord. De lengte van iedere tong bepaalt de toonhoogte.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Plucked%20Idiophones/Kalimba%2C%20Kenya.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "29fb4d6e1a02e05170a6bb921510d1862e5727cb903a3f24fd866b2c320dc4a9"
    },
    file: "kalimba-ke.sf3",
    bytes: 535360,
    sha256: "db54042edf4ffa7b9ed8440f0dd2f22fe6fd080386a545870256ed223e6e53ff",
    program: 108,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 39,
    range: [
      59,
      84
    ],
    defaultFor: 108,
    aliases: [
      "duimpiano",
      "kalimba Kenia"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "kalimba-tz",
    name: "Kalimba \xB7 Tanzania",
    family: "Tokkelidiofonen",
    category: "idiophone",
    excitation: "Aangeslagen metalen tongen dragen hun eigen stemmingen en resonantie van dit Tanzaniaanse exemplaar.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Plucked%20Idiophones/Kalimba%2C%20Tanzania.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "3baf7f72f4dcb0972fe90f2aaff8a00747955639336828d4b5c6e15f75cf3da9"
    },
    file: "kalimba-tz.sf3",
    bytes: 453504,
    sha256: "5bf00da456b93cc5a4acb980d3d202a2ef1dd99979a63c42dd5f343338f923b3",
    program: 108,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 40,
    range: [
      43,
      98
    ],
    aliases: [
      "kalimba Tanzania"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "lever-harp",
    name: "Keltische haakharp",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "Kortere snaren met individuele haakjes. De vingers tokkelen de snaar met een eigen aanslag en uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Composite%20Chordophones/Folk%20Harp.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "51787cb61af7cf75b12cf780a4bc7dc4c8b27b26a6076e24a26156df22fb4eaf"
    },
    file: "lever-harp.sf3",
    bytes: 3723404,
    sha256: "2516e9e77acc3b078189b741de0bbc5ee92d51d1ec553856a577b3c188f66901",
    program: 46,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 1,
    range: [
      36,
      93
    ],
    aliases: [
      "folk harp",
      "lever harp",
      "keltische harp"
    ],
    techniques: [
      "Normale vingerpluk"
    ],
    pitch: "pitched"
  },
  {
    id: "marimba",
    name: "Marimba",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Houten staven en buisresonatoren geven een diepe toon. De klank sterft uit nadat de mallet de toonstaaf heeft geraakt.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Marimba.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "8d13762fc61641976b09332b72d2c220cab41c21e9ce7e844e20797e1c8a8ea3"
    },
    file: "marimba.sf3",
    bytes: 443658,
    sha256: "60e246fc8c6f3107bde23fcf738886ed2b7b891b1ef561761f522cac95bc776e",
    program: 12,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 32,
    range: [
      41,
      97
    ],
    defaultFor: 12,
    techniques: [
      "Enkele aanslag met mallet"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "mbira-dzavadzimu",
    name: "Mbira dzavadzimu \xB7 Nyamaropa in B",
    family: "Tokkelidiofonen",
    category: "idiophone",
    excitation: "De duimen plukken metalen tongen in meerdere rijen. Hun lengte, stemming en resonantie geven de mbira zijn eigen klank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Plucked%20Idiophones/Mbira%20dzaVadzimu%20Nyamaropa%2C%20Zimbabwe%2C%20Low%20B.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "504bb03b04f7c122d65af37c7b26069a1905c03ea29aadcf112b5f387ebc603f"
    },
    file: "mbira-dzavadzimu.sf3",
    bytes: 588228,
    sha256: "f7e56c5b3602a4e7470f50dea37c0c4fd5a437dcb8d231bfbdcf48d5d55db686",
    program: 108,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 41,
    range: [
      46,
      86
    ],
    aliases: [
      "Zimbabwe",
      "mbira dzavadzimu"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "mbira-mavembe",
    name: "Mbira mavembe \xB7 Gandanga in G",
    family: "Tokkelidiofonen",
    category: "idiophone",
    excitation: "De tongen worden met duim of vinger getokkeld. Gandanga gebruikt een andere stemming dan Nyamaropa.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Plucked%20Idiophones/Mbira%20Mavembe%20(Gandanga)%2C%20Zimbabwe%2C%20Low%20G.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "ad08e0ede67225f3a1732e4b67f068c1acc3e2b705d6c2cab97d7809ab66224e"
    },
    file: "mbira-mavembe.sf3",
    bytes: 1307110,
    sha256: "b4606ebb13d26a8644d59a79ff0da706293305e62d72427a2c51425bb3f80a68",
    program: 108,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 42,
    range: [
      46,
      82
    ],
    aliases: [
      "Zimbabwe",
      "Gandanga"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "nyunga-nyunga",
    name: "Nyunga Nyunga \xB7 Mozambique in F",
    family: "Tokkelidiofonen",
    category: "idiophone",
    excitation: "De metalen tongen van het instrument staan in twee rijen en worden met de duimen in trilling gebracht.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Plucked%20Idiophones/Nyunga%20Nyunga%2C%20Mozambique%2C%20Low%20F.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "8e18fe52303147ae0e8da6b9761803c7742b0f1a9670599fcf0270610700a895"
    },
    file: "nyunga-nyunga.sf3",
    bytes: 627234,
    sha256: "78695eaca78dee02594c71d4b1952171aa27da556af4cb93a4b910fe60fb63a9",
    program: 108,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 43,
    range: [
      53,
      78
    ],
    aliases: [
      "nyunga nyunga",
      "mbira"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "oboe",
    name: "Hobo",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Twee rietbladen trillen tegen elkaar en brengen de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISoboe.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "oboe.sf3",
    bytes: 2537318,
    sha256: "2c9f1adeaba216ca596be418018ea695d684b3131cd2fc8fd367ef092210f58f",
    program: 68,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 68,
    range: [
      58,
      92
    ],
    defaultFor: 68,
    aliases: [
      "oboe"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "ocarina-alto",
    name: "Ocarina \xB7 standaardformaat",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Lucht blaast langs een rand en resoneert vooral in een gesloten kamer. De open toongaten veranderen die resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Ocarina%2C%20Typical%20-%20Sus.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "7d38daf8025e57245b50f817c9f256a6a414f70959cdc21d4151ccd77d3f24bc"
    },
    file: "ocarina-alto.sf3",
    bytes: 669330,
    sha256: "d542b3370cabe9125fefb44c169f06aacda12e933dc4bf6e419673ac8a9d30fe",
    program: 79,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 20,
    range: [
      69,
      86
    ],
    defaultFor: 79,
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "ocarina-small",
    name: "Ocarina \xB7 klein",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een kleine gesloten kamer resoneert op hogere tonen wanneer lucht langs de blaasrand stroomt.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Ocarina%2C%20Small%20-%20Sustain.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "19e924123d22ffb79198d25e6783e41d8557379af3d8312346fa95742573ed44"
    },
    file: "ocarina-small.sf3",
    bytes: 825630,
    sha256: "dcaed8c0e1cb12fa239dec2d4aafadc82909044286b437d12f8c67d8b93b7d69",
    program: 79,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 21,
    range: [
      81,
      97
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "ocean-drum",
    name: "Oceaantrommel",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Bij kantelen rollen korrels over het trommelvel en zwelt de golvende ruis aan.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Other%20Membranophones/Ocean%20Drum.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "cd85e4fb1e40adeaea8c1feec53985ef10fc8057549b1a3fc49c89313a3e03dd"
    },
    file: "ocean-drum.sf3",
    bytes: 374066,
    sha256: "eb29ba114edf25df9d7ed5eb2c35b2dd0303a9c34a4e9cd2fed7597fa85b71c7",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 81,
    range: [
      60,
      62
    ],
    aliases: [
      "ocean drum",
      "wave drum",
      "zeetrommel"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "piccolo-c-staccato",
    name: "Piccolo in C \xB7 staccato",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "Versilian Studios \xB7 VS Chamber Orchestra 2 Community Edition",
      url: "https://versilian-studios.com/vsco-community/",
      license: "CC0-1.0",
      licenseFile: "recordings/VSCO2-CE-CC0.txt",
      commit: "28092772094b2d9f1148d84cea97f4545b8c687d",
      licenseSha256: "36ffd9dc085d529a7e60e1276d73ae5a030b020313e6c5408593a6ae2af39673"
    },
    file: "piccolo-c-staccato.sf3",
    bytes: 45320,
    sha256: "9dbb7e6cea20c3daf51708b1952330e87f9d5c424d8540aa1ce2a5a2fdea249b",
    program: 72,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 72,
    range: [
      82,
      106
    ],
    techniques: [
      "staccato"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 65,
    techniqueOf: "piccolo-c",
    technique: "staccato"
  },
  {
    id: "piccolo-c",
    name: "Piccolo in C",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een luchtstraal trilt langs een scherpe rand in het mondgat.",
    source: {
      name: "Versilian Studios \xB7 VS Chamber Orchestra 2 Community Edition",
      url: "https://versilian-studios.com/vsco-community/",
      license: "CC0-1.0",
      licenseFile: "recordings/VSCO2-CE-CC0.txt",
      commit: "28092772094b2d9f1148d84cea97f4545b8c687d",
      licenseSha256: "36ffd9dc085d529a7e60e1276d73ae5a030b020313e6c5408593a6ae2af39673"
    },
    file: "piccolo-c.sf3",
    bytes: 159070,
    sha256: "44fed2e1bc233898739b4a9d2bb1b325302771388b956bb05c08dff7c417933a",
    program: 72,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 72,
    range: [
      79,
      103
    ],
    defaultFor: 72,
    aliases: [
      "piccolo",
      "kleine dwarsfluit"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "pipe-organ",
    name: "Pijporgel \xB7 hoofdwerk",
    family: "Toetsinstrumenten",
    category: "aerophone",
    excitation: "Wind stroomt door de orgelpijp zodra de toets een klep opent. De samenstelling van de registers bepaalt de klanksterkte en boventonen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Pipe%20Organ%20-%20Loud.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "6fb466b55f61396bcd352c10974de9e00a24aa96936b45bf3754a565fe3384b5"
    },
    file: "pipe-organ.sf3",
    bytes: 1964364,
    sha256: "3aaf69c95d2f098c2e76906379ea895127fab17e64f7c0fca097f260e99a5f08",
    program: 19,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 14,
    range: [
      36,
      97
    ],
    defaultFor: 19,
    aliases: [
      "kerkorgel",
      "pipe organ"
    ],
    techniques: [
      "Hoofdwerk"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "psaltery-bowed",
    name: "Psalterium \xB7 gestreken",
    family: "Strijkinstrumenten",
    category: "chordophone",
    excitation: "Een strijkstok houdt \xE9\xE9n draad aan de buitenkant van het psalterium in trilling. De aanzet bouwt geleidelijk op.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Psaltery%2C%20Bowed%20and%20Plucked%20-%20LongBow.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "7b5ca2ba88ec736aacbe594701ae4ba3abc2563b2122be772e9b4cbbb22e4ab8"
    },
    file: "psaltery-bowed.sf3",
    bytes: 815952,
    sha256: "a68674b7f79ac1fa4d7af79ccb813904f1a7de110417e6b6cb73bcef9da357da",
    program: 110,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 5,
    range: [
      67,
      91
    ],
    aliases: [
      "bowed psaltery"
    ],
    techniques: [
      "Lange streek"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "psaltery-plucked",
    name: "Psalterium \xB7 getokkeld",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "De getokkelde draad klinkt direct aan en sterft uit tegen het klankblad.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Psaltery%2C%20Bowed%20and%20Plucked%20-%20Pluck.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "d173008e64f1b00fd42bae4b11c1151f6ff2ca9fb21c29d9c8fa66cc9bf6e071"
    },
    file: "psaltery-plucked.sf3",
    bytes: 386722,
    sha256: "ee646f73527d9400a98fb0aa0d2b6fe0df739cc3a569c33a7950aaeea82c3f93",
    program: 15,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 4,
    range: [
      67,
      91
    ],
    pitch: "pitched"
  },
  {
    id: "quinto",
    name: "Quinto",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De kleinere, hoog gestemde congavariant reageert scherp op vingerslagen. Iedere slag gebruikt de opname van de quinto.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Conga.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "57b2084d40e10964bbe2eee886f9dda56da57bb0f7ee477671d34fd452f8f3cc"
    },
    file: "quinto.sf3",
    bytes: 65676,
    sha256: "fe899279487d651fe5f97e9178a343aca37570500217267136a22043ba595e97",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 68,
    range: [
      62,
      63
    ],
    techniques: [
      "Open \xB7 MIDI 63",
      "Gedempt \xB7 MIDI 62"
    ],
    pitch: "unpitched",
    keys: [
      62,
      63
    ],
    oneShot: true,
    playbackKey: 63
  },
  {
    id: "ratchet",
    name: "Ratel",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een veer raakt na elkaar de tanden van een draaiend wiel. De snelheid van de beweging bepaalt het ritme van de klikken.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Ratchet.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "ac35695a52cc6733106d7c6f08151a74ac7d4fddc3b9a48fe0d8892c4fb450d0"
    },
    file: "ratchet.sf3",
    bytes: 459562,
    sha256: "a5fd62656dd2e66532454bf523a9ae7b029fd358639dafec7227d322c2474620",
    program: 115,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 77,
    range: [
      60,
      65
    ],
    aliases: [
      "ratchet",
      "rattle",
      "raganella"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "recorder-alto",
    name: "Altblokfluit in F",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Adem raakt het labium via het windkanaal. De langere luchtkolom geeft de altblokfluit zijn lagere, ronde klank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Baroque%20Alto%20Recorder%20-%20Sustain.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "5e5477d23697a3e98efe6521a0ea682e8765daac26a248772366f02de6c1ab7d"
    },
    file: "recorder-alto.sf3",
    bytes: 1093310,
    sha256: "da35647822f80792ab6e37d43801fdb7a27e72b26d5cc84bd14b2a36f431d64f",
    program: 74,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 17,
    range: [
      65,
      91
    ],
    aliases: [
      "alto recorder"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "recorder-bass",
    name: "Basblokfluit in F",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een lange pijp met grote openingen geeft lage boventonen met de zachte ademaanzet van een blokfluit.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Baroque%20Bass%20Recorder%20-%20Sustain.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "e849ef15e8c0e555285108a7f6bb723089a04150ded28046b19401efa338d988"
    },
    file: "recorder-bass.sf3",
    bytes: 852608,
    sha256: "4132717066dbe1b79db2b7d5b30f21f1e33dfcd614f10611915c6f908a8f63bd",
    program: 74,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 19,
    range: [
      53,
      79
    ],
    aliases: [
      "bass recorder"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "recorder-soprano",
    name: "Sopraanblokfluit in C",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een windkanaal stuurt de adem tegen een labium. De vingerzetting verandert de effectieve lengte van de luchtkolom.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Baroque%20Soprano%20Recorder%20-%20Sustain.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "f56f6e1913e422a9d0acd439b03ba327848127e96614da8f1de2c7804a06e171"
    },
    file: "recorder-soprano.sf3",
    bytes: 1200574,
    sha256: "1805673c31f4851df50f2627ddd3d10b06ea59fdd758fe16274b86414153b794",
    program: 74,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 16,
    range: [
      72,
      98
    ],
    defaultFor: 74,
    aliases: [
      "blokfluit",
      "soprano recorder"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "recorder-tenor",
    name: "Tenorblokfluit in C",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Het labium zet een langere luchtkolom in trilling. De openingen regelen de noten in het tenorregister.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Edge-blown%20Aerophones/Baroque%20Tenor%20Recorder%20-%20Sustain.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "4cd67ae5101e7193812823046784602c057224d66059697d13e1e6fa4d9e0d49"
    },
    file: "recorder-tenor.sf3",
    bytes: 1115890,
    sha256: "660423943a05f91d36f60b1133b653d68a3270e158997509ef250881d3df97a5",
    program: 74,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 18,
    range: [
      60,
      86
    ],
    aliases: [
      "tenor recorder"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "rope-tension-snare",
    name: "Touwgespannen snaredrum",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Touwen spannen de vellen van de trom. Slagstok en aangespannen snaarmat geven de kenmerkende marsklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Snare%20Drum%2C%20Rope%20Tension.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "08bccacb4444a9a4f3163f1a04078e462f702f4d0b3f58ad95d90d93ccee12b9"
    },
    file: "rope-tension-snare.sf3",
    bytes: 284664,
    sha256: "e351c6c0debb46cdbdf0b70d6eb6789fa3d410af049e2198825e5fa780594d3c",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 61,
    range: [
      60,
      65
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "saxello-bb",
    name: "Saxello in Bes",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Enkel riet en een grotendeels rechte sopraansaxboring met gebogen hals en schuin geplaatste beker.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Reed%20Aerophones/Saxello%20-%20Non-Vibrato.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "014f8a80f05a54258bf0127cfa20b9c9df09fac531728ea945cd51f124340c9d"
    },
    file: "saxello-bb.sf3",
    bytes: 1153858,
    sha256: "7c1ddd2dd4c8bda148f452d34aa3cdf7ada3659037e97d913312d88daba92783",
    program: 64,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 27,
    range: [
      58,
      89
    ],
    aliases: [
      "saxello"
    ],
    techniques: [
      "Aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "shaker-large",
    name: "Shaker \xB7 groot",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "De korrels bewegen over een grotere schaal. De beweging van de hand bepaalt de aanzet en de uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Shaker%2C%20Large.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "a3a0c5be2a03e3881e0d72ff5f9ff72f1b0429fe06cbd6e28d52a0a794105a81"
    },
    file: "shaker-large.sf3",
    bytes: 56924,
    sha256: "b744b3d3ecbb586bf4cb00835af08576bf8a9644c1d64eda6d68d7f7562f738d",
    program: 69,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 80,
    range: [
      60,
      62
    ],
    aliases: [
      "large shaker"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "shaker-small",
    name: "Shaker \xB7 klein",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Korrels raken de schaal bij iedere schudbeweging. De richting en aanslagduur geven verschillende ruispatronen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Shaker%2C%20Small.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "c28b6db49b2747dbe3f0a53d16a22383b213b26a25b0518ed3a333ad91ed33a8"
    },
    file: "shaker-small.sf3",
    bytes: 143510,
    sha256: "f4985e92f29f62d95b35de29f8c0a009bed1b5ae091206fbac619abedf3f3b37",
    program: 69,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 56,
    range: [
      60,
      67
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65,
      66,
      67
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "slapstick",
    name: "Zweepplank",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Twee houten latten slaan tegen elkaar en geven een korte zweepslag.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Slapstick.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "f4182cbb362dda7f1f66ad4bed8e6c0a6cc57215d0a6f955e9e07509b3d0958e"
    },
    file: "slapstick.sf3",
    bytes: 18774,
    sha256: "423b1c1d69f5d4c73911433f18dbb2c3731b8502afa10785d61e8f6199cf7fdd",
    program: 115,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 72,
    range: [
      60,
      61
    ],
    aliases: [
      "slapstick",
      "whip",
      "Frusta"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "sleigh-bells",
    name: "Sleebellen",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Bij iedere schudbeweging bewegen de metalen kogeltjes langs de schellen. De inzet bestaat uit een reeks korte belslagen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Sleigh%20Bells.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "36e8c48f96f06a2e6b8c5f8e08f916fe165779c7a31c1eb02af4f1d564c71a98"
    },
    file: "sleigh-bells.sf3",
    bytes: 243560,
    sha256: "491244adfb537d6f07c0b441289663e5a3c0421cf14707ee7a2ad5910c651128",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 73,
    range: [
      60,
      64
    ],
    aliases: [
      "sleigh bells",
      "jingle bells",
      "schellenkrans"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "slit-drum",
    name: "Spleettrommel",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok slaat op de lippen van een uitgeholde houten kast. De lengte van de lip bepaalt de toon van de aanslag.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Slit%20Drum.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "ca4731c7f8b90592201d9e55efb66de9534dea9e34bc740e629ee0f44853d976"
    },
    file: "slit-drum.sf3",
    bytes: 96280,
    sha256: "dbcef5322be32c5f30fabd42b8930e2ce73879510b01a00676a11845f234a5ea",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 79,
    range: [
      60,
      61
    ],
    aliases: [
      "slit drum",
      "log drum",
      "spleettrom"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "snare-drum",
    name: "Snaredrum",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Slagstokken raken het slagvel. Snaren tegen het resonantievel geven het kenmerkende ratelende geluid.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Snare%20Drum%2C%20Modern%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "e731950940683b944bbae86307b3c1ad6693724818b8ea862ff83c032dc4316f"
    },
    file: "snare-drum.sf3",
    bytes: 673552,
    sha256: "fbcfdcb6d70dbecb0919d048b8b6a7eea5a83edac933966222123f6e79990c68",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 60,
    range: [
      38,
      65
    ],
    aliases: [
      "kleine trom",
      "snare"
    ],
    techniques: [
      "Met snaren \xB7 MIDI 38",
      "Zonder snaren \xB7 MIDI 60",
      "Roffel \xB7 MIDI 62/63"
    ],
    pitch: "unpitched",
    keys: [
      38,
      60,
      62,
      63,
      64,
      65
    ],
    oneShot: true,
    playbackKey: 38
  },
  {
    id: "soprano-sax-bb-vibrato",
    name: "Sopraansaxofoon in Bes \xB7 vibrato",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISsopranosaxophone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "soprano-sax-bb-vibrato.sf3",
    bytes: 3247740,
    sha256: "9e3cb65a9dda28d7fb9acb6323b94cfc4781a8afa84bf85382fbda24deb14d21",
    program: 64,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 64,
    range: [
      56,
      87
    ],
    techniques: [
      "vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65,
    techniqueOf: "soprano-sax-bb",
    technique: "vibrato"
  },
  {
    id: "soprano-sax-bb",
    name: "Sopraansaxofoon in Bes",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk en brengt de luchtkolom op gang.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISsopranosaxophone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "soprano-sax-bb.sf3",
    bytes: 3218770,
    sha256: "87d5f0580c3bd22d18ef41f19e9b6eea052217c4509a8e87ae5c75add348dbf0",
    program: 64,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 64,
    range: [
      56,
      87
    ],
    defaultFor: 64,
    aliases: [
      "sopraansax",
      "soprano saxophone"
    ],
    techniques: [
      "aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "steelpan-c-tenor",
    name: "Steelpan \xB7 C-tenor",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Twee stokken met rubberkoppen slaan de afzonderlijk gestemde velden van een stalen pan aan. Elk veld laat een eigen grondtoon en gekoppelde metaalmodi resoneren.",
    source: {
      name: "Jeff Learman \xB7 jSteelDrum",
      url: "https://github.com/sfzinstruments/jlearman.SteelDrum/blob/dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e/jSteelDrum-noxfade.sfz",
      license: "Unlicense",
      licenseFile: "recordings/Jeff-Learman-SteelPan-Unlicense.txt",
      licenseSha256: "88d9b4eb60579c191ec391ca04c16130572d7eedc4a86daa58bf28c6e14c9bcd",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/jlearman.SteelDrum/dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e/LICENSE",
      recording: "E\xE9n handgemaakte chromatische C-tenorpan, 24 halve tonen, vijf dynamieklagen in de bron.",
      revision: "dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e",
      patchSha256: "ca3ebc7f72e171bc6fa7e48d3a9393d51381db0d6f6e86938001cdc930007888"
    },
    file: "steelpan-c-tenor.sf3",
    bytes: 3012380,
    sha256: "b2bcd92e998d597bedb6c1802809d40d87334e1f119efd8d3ac6ae2813b586f6",
    program: 114,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 102,
    range: [
      60,
      83
    ],
    defaultFor: 114,
    aliases: [
      "steel drum",
      "steelpan",
      "tenor pan"
    ],
    techniques: [
      "Enkele malletaanslag"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "strumstick",
    name: "Strumstick",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "Een lichte langhalsluit met drie snaren. De vinger trekt de snaar zijwaarts en geeft een korte heldere aanslag.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Composite%20Chordophones/Strumstick.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "450e4ab1a58136191b51dadd2de5c3f0ddb01edacfbcb3fb28e8b619defd3a09"
    },
    file: "strumstick.sf3",
    bytes: 1481658,
    sha256: "c21b05d4daa05db1a0adaa62a547173da797087af2c82c914173867ded3b9fd4",
    program: 25,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 2,
    range: [
      48,
      84
    ],
    pitch: "pitched"
  },
  {
    id: "suspended-cymbal",
    name: "Hangend bekken",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een slag op \xE9\xE9n hangend bekken zet het metaal in trilling. De opgenomen aanslagen en roffels hebben een lange uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Suspended%20Cymbal%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "a45d64a46a0d7e04b35b3458a0efeb20e3d90bdd3b3b40dd57f9612a2ab786a2"
    },
    file: "suspended-cymbal.sf3",
    bytes: 2093796,
    sha256: "3daaf1b95612d5b92c021778b33adf03c7b789412963035ece18d5f353907e3d",
    program: 14,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 54,
    range: [
      60,
      72
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62,
      63,
      64,
      65,
      66,
      67,
      68,
      69,
      70,
      71,
      72
    ],
    oneShot: true,
    playbackKey: 64
  },
  {
    id: "tambourine",
    name: "Tamboerijn",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Bij een slag of schudbeweging botsen de schellen tegen elkaar. De aanslagvorm bepaalt de duur en het ritme.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Tambourine%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "88b4ffd83e6533850e6ced123515cc46fe928f8ffc7de1740608f240a4170ce0"
    },
    file: "tambourine.sf3",
    bytes: 301220,
    sha256: "e1ae533223783accffba4032cd97c9b707e542c36b22e7050e99d9d36cad6983",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 52,
    range: [
      60,
      62
    ],
    aliases: [
      "tambourine"
    ],
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "tenor-sax-bb",
    name: "Tenorsaxofoon in Bes",
    family: "Houtblazers",
    category: "aerophone",
    excitation: "Een enkel riet trilt tegen het mondstuk. Een langere conische buis geeft de tenorsax zijn lagere, volle toon.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Aerophones/Reed%20Aerophones/Tenor%20Saxophone%20-%20Non-Vibrato.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "c300ebf9c2fe84d9bb88cedf0fb9b10c044d1ae3310936fac4bda0703fd2be1b"
    },
    file: "tenor-sax-bb.sf3",
    bytes: 5185660,
    sha256: "c5393468dbe09cf5124520dc3d71a993489c8ed614c7cb4cf54728bb8367b7ad",
    program: 66,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 26,
    range: [
      44,
      89
    ],
    defaultFor: 66,
    aliases: [
      "tenorsax",
      "tenor saxophone"
    ],
    techniques: [
      "Aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "tenor-trombone",
    name: "Tenortrombone",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "Trillende lippen brengen een luchtkolom op gang; de schuif wijzigt de lengte binnen dezelfde boventoon.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MIStenortrombone.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "tenor-trombone.sf3",
    bytes: 3921038,
    sha256: "53b38cc5f066c06c1b20af45dfb7d5eda544da3eb2254a93518f60eb5f56381f",
    program: 57,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 57,
    range: [
      40,
      72
    ],
    defaultFor: 57,
    aliases: [
      "tenor trombone",
      "trombone"
    ],
    techniques: [
      "aangehouden toon"
    ],
    pitch: "pitched",
    onsetToleranceMs: 25
  },
  {
    id: "timpani",
    name: "Pauken",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "Een vilten mallet slaat een vel boven een ketel aan. De velspanning bepaalt de noot, met een afgeronde aanzet en lange resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Timpani%202%20-%20Scale.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "2e1953d4c3c79c187d312f4f93a7249f3024dbc5b4b69b8190c9d68925fb5ab4"
    },
    file: "timpani.sf3",
    bytes: 789942,
    sha256: "9a8bf3efc0e0276d69f0a98627a57ed7dfce3aaeb4888c2dfb02289570768062",
    program: 47,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 58,
    range: [
      38,
      59
    ],
    defaultFor: 47,
    aliases: [
      "timpani",
      "keteltrom"
    ],
    techniques: [
      "Enkele aanslag met mallet"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "tom-high",
    name: "Tom \xB7 hoog",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De stok of zachte mallet slaat het vel van de hoge tom aan. De ketel versterkt de korte resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Tom%201.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "43a404f9a247b296694f06b9bf3f3d81b898518a24da7b16a3794f8e926c0eed"
    },
    file: "tom-high.sf3",
    bytes: 265766,
    sha256: "229fe3762258ba0d08c371c64220f093b5c5a2c34ffe59f06933b990340c6e68",
    program: 117,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 66,
    range: [
      64,
      65
    ],
    pitch: "unpitched",
    keys: [
      64,
      65
    ],
    oneShot: true,
    playbackKey: 64
  },
  {
    id: "tom-low",
    name: "Tom \xB7 laag",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De grotere lage tom heeft een dieper resonantiegebied. De stokaanslag geeft de snelle transi\xEBnt.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Tom%202.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "de0b0524ec08f25a69427034fd60c3d6f88809622c248c276ff188bb9a59a479"
    },
    file: "tom-low.sf3",
    bytes: 256054,
    sha256: "7c915d8a94500094a5e2fee6b54271bdc0e13a22c1cfbad32b145d5851be7ce3",
    program: 117,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 67,
    range: [
      64,
      65
    ],
    pitch: "unpitched",
    keys: [
      64,
      65
    ],
    oneShot: true,
    playbackKey: 64
  },
  {
    id: "triangle",
    name: "Triangel",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een slagpen raakt gebogen staal. De open toon blijft resoneren en de hand kan die trilling dempen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Triangles.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "5a4ae070403e6778505aa5ea73a109a8fd72caccde18f5fd8ca0b3a33cc2574c"
    },
    file: "triangle.sf3",
    bytes: 275460,
    sha256: "6fafc6b5e5a54d4494c652bb9a4579952f654ae4eacfebafbce07d0d6f7f4d20",
    program: 112,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 44,
    range: [
      80,
      84
    ],
    techniques: [
      "Gedempt \xB7 MIDI 80",
      "Open \xB7 MIDI 81",
      "Roffel \xB7 MIDI 82"
    ],
    pitch: "unpitched",
    keys: [
      80,
      81,
      82,
      83,
      84
    ],
    oneShot: true,
    playbackKey: 81
  },
  {
    id: "trumpet-bb",
    name: "Trompet in Bes",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "Trillende lippen in een ketelvormig mondstuk, met ventielen om extra buislengte in te schakelen.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISBbtrumpet.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "trumpet-bb.sf3",
    bytes: 3657350,
    sha256: "67d73ac232f8f10f36b997b1b204bdb18c7aa50fed80283c6afa8cd7e546cb4c",
    program: 56,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 56,
    range: [
      52,
      87
    ],
    defaultFor: 56,
    aliases: [
      "Bb trumpet",
      "Bes-trompet"
    ],
    techniques: [
      "aangehouden toon zonder vibrato"
    ],
    pitch: "pitched",
    onsetToleranceMs: 25
  },
  {
    id: "trumpet-c",
    name: "Trompet in C \xB7 IRCAM",
    family: "Koperblazers",
    category: "aerophone",
    excitation: "Lippen brengen de luchtkolom in trilling. De ventielen verlengen de buis in stappen. De kortere C-buis klinkt op geschreven toonhoogte.",
    source: {
      name: "IRCAM Studio On Line \xB7 TinySOL",
      url: "https://doi.org/10.5281/zenodo.3632193",
      license: "CC-BY-4.0",
      licenseFile: "recordings/TinySOL-CC-BY-4.txt",
      licenseSha256: "dbbdd1925c6c4320339b7ecd7be2bb8e7340fb1b19f253755247526bf6fafa40",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      recording: "C-trompet uit IRCAM Studio On Line (Parijs, 1996\u20131999), ordinario zonder demper. De openbare catalogus vermeldt merk en model niet.",
      attribution: "TinySOL (2020), Carmine Emanuele Cella, Daniele Ghisi, Vincent Lostanlen, Fabien L\xE9vy, Joshua Fineberg en Yan Maresz. Originele SOL-opnamen: IRCAM, Parijs. Versie 10.5281/zenodo.3632193, https://doi.org/10.5281/zenodo.3632193. Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/. Guitarist Companion verzorgde selectie, aanslaguitlijning, kalibratie van toonhoogte en niveaus, monoconversie, lussen en SF3-codering.",
      revision: "10.5281/zenodo.3632193",
      patchSha256: "138e32b5e605a9de9373d800186b15b8d24a8b48228bb27df0481472ae6c5beb"
    },
    file: "trumpet-c.sf3",
    bytes: 8521480,
    sha256: "34693d248cbfe878e0059c5348eb26ea4296daa139fc5dc240bf960829002384",
    program: 56,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 107,
    range: [
      54,
      86
    ],
    aliases: [
      "C-trompet",
      "C trumpet",
      "Trompette en ut"
    ],
    techniques: [
      "Aangehouden solotoon zonder demper"
    ],
    pitch: "pitched",
    onsetToleranceMs: 65
  },
  {
    id: "tubular-bells",
    name: "Buisklokken",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Een hamer raakt de bovenkant van een hangende metalen buis. De buis blijft na de slag resoneren.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Tubular%20Bells%202.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "9ce2237fe3d23921500c6e537bb03b563b2a29dc7f9ba31c6b72bc49631208c6"
    },
    file: "tubular-bells.sf3",
    bytes: 2157284,
    sha256: "1b8a32afa947181462fd3f81a8f9ca4f2852752c304fc6316ca7866c1d3f87e9",
    program: 14,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 36,
    range: [
      60,
      79
    ],
    defaultFor: 14,
    aliases: [
      "tubular bells",
      "orkestklokken"
    ],
    techniques: [
      "Enkele aanslag met mallet"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "tumba",
    name: "Tumba",
    family: "Velslagwerk",
    category: "membranophone",
    excitation: "De grotere, laag gestemde congavariant krijgt zijn donkere toon door het brede gespannen vel en de diepe klankkast.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Membranophones/Struck%20Membranophones/Conga.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "57b2084d40e10964bbe2eee886f9dda56da57bb0f7ee477671d34fd452f8f3cc"
    },
    file: "tumba.sf3",
    bytes: 86786,
    sha256: "8458c737cf3be9a2081c58b7fc855de825c98a85c25bb52acea75e805e2bf2ef",
    program: 116,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 69,
    range: [
      62,
      64
    ],
    techniques: [
      "Open \xB7 MIDI 64",
      "Gedempt \xB7 MIDI 62"
    ],
    pitch: "unpitched",
    keys: [
      62,
      64
    ],
    oneShot: true,
    playbackKey: 64
  },
  {
    id: "ukulele-concert-kala",
    name: "Concertukulele \xB7 Kala KA-CE",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "De vingers tokkelen vier snaren. Het concertformaat heeft een mensuur tussen sopraan en tenor. De gebruikelijke hoge G-snaar geeft een gelaagde samenklank wanneer meerdere snaren samen klinken.",
    source: {
      name: "Fran\xE7ois W. Nel \xB7 Ukulele",
      url: "https://github.com/francoiswnel/Ukulele",
      license: "CC0-1.0",
      licenseFile: "recordings/Francois-W-Nel-Kala-CC0.txt",
      licenseSha256: "0330d93b859d5a0d1004b150a30a19aa7e672682f806c4d4e8340a326927532d",
      licenseUrl: "https://raw.githubusercontent.com/francoiswnel/Ukulele/96afd02638d803b992069cd7c7dc16767e80f4c8/README.md",
      recording: "E\xE9n Kala KA-CE concertukulele. Afzonderlijke getokkelde tonen, met in de bron aangegeven snaar en toonhoogte.",
      revision: "96afd02638d803b992069cd7c7dc16767e80f4c8",
      patchSha256: "0330d93b859d5a0d1004b150a30a19aa7e672682f806c4d4e8340a326927532d"
    },
    file: "ukulele-concert-kala.sf3",
    bytes: 914788,
    sha256: "d74c84c65141618b1231570149e6ddaf08eec8c2f41772324ea01d037faeecf9",
    program: 24,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 108,
    range: [
      60,
      87
    ],
    aliases: [
      "concertukulele",
      "concert ukulele",
      "Kala KA-CE"
    ],
    techniques: [
      "Getokkelde noten in de eerste beschikbare snaarpositie"
    ],
    pitch: "pitched"
  },
  {
    id: "ukulele-tenor",
    name: "Tenorukulele \xB7 Flight Fireball",
    family: "Tokkelinstrumenten",
    category: "chordophone",
    excitation: "De vingers brengen de vier snaren in trilling. Het langere tenorformaat geeft de klankkast en snaren meer tijd om door te klinken. Een klop op de kast en een gedempte strum hebben afzonderlijke opnamen.",
    source: {
      name: "Mateusz D\u0105browski \xB7 FreePats",
      url: "https://freepats.zenvoid.org/GuitarFamily/ukulele.html",
      license: "CC0-1.0",
      licenseFile: "recordings/FreePats-Ukulele-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/freepats/ukulele1/86d345f6f7b79a106ace98eca0da19b087786dba/LICENSE.txt",
      recording: "Flight Fireball-tenorukulele. De getokkelde tonen komen uit \xE9\xE9n sessie met dezelfde R\xD8DE Podcaster-microfoon, positie en gain. De gedempte strum is in een afzonderlijke sessie met hetzelfde instrument opgenomen.",
      revision: "86d345f6f7b79a106ace98eca0da19b087786dba",
      patchSha256: "03c1758879cf937cf7d1dac86d560d16ec47e7fb1c82c4601a6f6476ee420f72"
    },
    file: "ukulele-tenor.sf3",
    bytes: 392138,
    sha256: "03997160ef8a489181976fc5d0df4d335e8adb21d3f0b912ff30e42cf7aa9241",
    program: 24,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 100,
    range: [
      47,
      86
    ],
    aliases: [
      "ukulele",
      "ukelele",
      "tenor uke",
      "Flight Fireball"
    ],
    techniques: [
      "Getokkelde toon",
      "Klop op de kast \xB7 MIDI 47",
      "Gedempte strum \xB7 MIDI 48"
    ],
    pitch: "pitched",
    keys: [
      47,
      48,
      58,
      59,
      60,
      61,
      62,
      63,
      64,
      65,
      66,
      67,
      68,
      69,
      70,
      71,
      72,
      73,
      74,
      75,
      76,
      77,
      78,
      79,
      80,
      81,
      82,
      83,
      84,
      85,
      86
    ],
    unpitchedKeys: [
      47,
      48
    ]
  },
  {
    id: "upright-piano-knight",
    name: "Staande piano \xB7 Knight",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Verticaal snaarstel en klankbord. De vilten hamer geeft per aanslag een eigen verhouding tussen grondtoon en boventonen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Upright%20Piano%2C%20Knight.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "38a336299a5e98d8dc6cdb010a0efe600ab00968b2ad1af9003af7694b5e8297"
    },
    file: "upright-piano-knight.sf3",
    bytes: 6295060,
    sha256: "64d523b033ea51b0d76aa1e9d9b623f0cd331ed92f3c8f7ce75e16e99eef4df8",
    program: 1,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 8,
    range: [
      21,
      108
    ],
    aliases: [
      "upright piano"
    ],
    pitch: "pitched"
  },
  {
    id: "upright-piano-yamaha",
    name: "Staande piano \xB7 Yamaha",
    family: "Toetsinstrumenten",
    category: "chordophone",
    excitation: "Vilten hamers slaan verticale snaren aan. De compacte kast geeft het instrument een andere resonantie dan een vleugel.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Chordophones/Zithers/Upright%20Piano%2C%20Yamaha.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "740c779f936e04f6b2aa7c88c5a941a060c2365dd978c4a2c7bb358a309047a4"
    },
    file: "upright-piano-yamaha.sf3",
    bytes: 1064418,
    sha256: "07a437fdfcdc18db632c2b2d634a2da2080d9e7f8b83fcef4a9bc085e5722e1d",
    program: 1,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 9,
    range: [
      28,
      100
    ],
    aliases: [
      "Yamaha upright"
    ],
    pitch: "pitched"
  },
  {
    id: "vibraphone-bowed",
    name: "Vibrafoon \xB7 gestreken",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Een strijkstok raakt de rand van de aluminium staaf. Wrijving laat de toon geleidelijk aanzwellen.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Vibraphone%20-%20Bowed.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "304e09d434b181d9f1b48648cee246dc44568f36a92b81e7715098858c1f5245"
    },
    file: "vibraphone-bowed.sf3",
    bytes: 498734,
    sha256: "e9f168cf056aad8d75df61e1331cc9f4c594cdcb909c98f89e43f53017704504",
    program: 11,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 34,
    range: [
      57,
      89
    ],
    techniques: [
      "Gestreken staaf"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "vibraphone",
    name: "Vibrafoon",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Zachte mallets slaan aluminium staven aan. De open resonatoren dragen de lange metaaltoon.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Vibraphone%20-%20Soft%20Mallets.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "92ff34fd739d14df29580f33421c54244121dc347e21d4263e58f3ce72c9b605"
    },
    file: "vibraphone.sf3",
    bytes: 1429578,
    sha256: "84ada126de601fc3337946dae7dc218705017c2ff1a38fb3d029f053e0146a65",
    program: 11,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 33,
    range: [
      53,
      89
    ],
    defaultFor: 11,
    aliases: [
      "vibraphone"
    ],
    techniques: [
      "Zachte mallets"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "vibraslap",
    name: "Vibraslap",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een tik op de houten kogel zet een veer en metalen pennen in beweging. De klankkast versterkt de ratelende uitklank.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Vibraslap.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "3e72504b1ecff7e29dc75701db8f7c764950cceb81602528cfce9346322839ea"
    },
    file: "vibraslap.sf3",
    bytes: 58908,
    sha256: "f3ade58bf3ade4bb36406448ebbf060cb465ae5043416151c7f18b81dcf1d422",
    program: 58,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 74,
    range: [
      58,
      58
    ],
    aliases: [
      "vibra-slap"
    ],
    pitch: "unpitched",
    keys: [
      58
    ],
    oneShot: true,
    playbackKey: 58
  },
  {
    id: "viola-pizzicato",
    name: "Altviool \xB7 pizzicato",
    family: "Strijkers",
    category: "chordophone",
    excitation: "Een vinger tokkelt de snaar. De aangeslagen snaar klinkt daarna uit.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISviola.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "viola-pizzicato.sf3",
    bytes: 954212,
    sha256: "0a5ae60a540a729da956e98ea99263a70225b9f2d33648088ee2dc9b03f65f83",
    program: 45,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 41,
    range: [
      48,
      88
    ],
    aliases: [
      "altviool"
    ],
    techniques: [
      "pizzicato"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 38,
    techniqueOf: "viola",
    technique: "pizzicato"
  },
  {
    id: "viola",
    name: "Altviool \xB7 arco",
    family: "Strijkers",
    category: "chordophone",
    excitation: "De haren van de strijkstok brengen de snaar met herhaalde wrijving in trilling.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISviola.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "viola.sf3",
    bytes: 3798618,
    sha256: "fa43ffe647ab388f4b1acfdb1627a2ee09eae7e3a311223924d60d46919bbd29",
    program: 41,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 41,
    range: [
      48,
      88
    ],
    defaultFor: 41,
    aliases: [
      "altviool"
    ],
    techniques: [
      "arco"
    ],
    pitch: "pitched",
    onsetToleranceMs: 90
  },
  {
    id: "violin-pizzicato",
    name: "Viool \xB7 pizzicato",
    family: "Strijkers",
    category: "chordophone",
    excitation: "Een vinger tokkelt de snaar. De aangeslagen snaar klinkt daarna uit.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISviolin.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "violin-pizzicato.sf3",
    bytes: 1022858,
    sha256: "d19e72a5575c91ed12c2b03a7a3f34072147511a251e904807522990f90b1658",
    program: 45,
    bankMSB: 114,
    bankLSB: 0,
    patchProgram: 40,
    range: [
      55,
      95
    ],
    aliases: [
      "viool"
    ],
    techniques: [
      "pizzicato"
    ],
    pitch: "pitched",
    oneShot: true,
    onsetToleranceMs: 38,
    techniqueOf: "violin",
    technique: "pizzicato"
  },
  {
    id: "violin",
    name: "Viool \xB7 arco",
    family: "Strijkers",
    category: "chordophone",
    excitation: "De haren van de strijkstok brengen de snaar met herhaalde wrijving in trilling.",
    source: {
      name: "University of Iowa Electronic Music Studios",
      url: "https://theremin.music.uiowa.edu/MISviolin.html",
      license: "Unrestricted project use",
      terms: "https://theremin.music.uiowa.edu/MIS.html",
      licenseFile: "recordings/Iowa-MIS-voorwaarden.txt",
      licenseSha256: "4b9c50fc27fa0515b31a237af79cc0f98201786253bfc771852bdf9f78545bbb"
    },
    file: "violin.sf3",
    bytes: 3993338,
    sha256: "79ee73fc66657b13ffc9f232175ceaa1e4fc644bb028d19ec24fae8f11524ac1",
    program: 40,
    bankMSB: 111,
    bankLSB: 0,
    patchProgram: 40,
    range: [
      55,
      96
    ],
    defaultFor: 40,
    aliases: [
      "viool"
    ],
    techniques: [
      "arco"
    ],
    pitch: "pitched",
    onsetToleranceMs: 90
  },
  {
    id: "wine-glasses",
    name: "Glasharp \xB7 wijnglazen",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Een vochtige vinger wrijft over de rand van een glas. De hoeveelheid water bepaalt de resonante toonhoogte.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Friction%20Idiophones/Wine%20Glasses%20-%20Fast.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "ecea2c621561e1cad54392a83126f85dc83b0b6a0e1708c9d3934b72b35d6d80"
    },
    file: "wine-glasses.sf3",
    bytes: 257448,
    sha256: "12bdd7ad615c7340624dad260991f70cb3e98787109af7e3ca090c66a3397e11",
    program: 92,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 82,
    range: [
      74,
      87
    ],
    aliases: [
      "glass harp",
      "musical glasses",
      "wine glasses",
      "glazenharp"
    ],
    pitch: "pitched",
    onsetToleranceMs: 26
  },
  {
    id: "woodblock",
    name: "Woodblock",
    family: "Hand- en orkestslagwerk",
    category: "idiophone",
    excitation: "Een stok raakt een hol houten blok. De uitsparing bepaalt de korte, droge resonantie.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Woodblock.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "711d637a3c1fd20ed5653b0a95f5529ed1c40d1997cf33d31d9501df5bd5b2f8"
    },
    file: "woodblock.sf3",
    bytes: 102798,
    sha256: "b075aeaee776d457c95dceacc92ede4453599ea9660d6cf33128cce81d7fec0b",
    program: 115,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 49,
    range: [
      60,
      62
    ],
    defaultFor: 115,
    pitch: "unpitched",
    keys: [
      60,
      61,
      62
    ],
    oneShot: true,
    playbackKey: 60
  },
  {
    id: "wurlitzer-ep200",
    name: "Elektrische piano \xB7 Wurlitzer EP200",
    family: "Elektromechanische toetsen",
    category: "electrophone",
    excitation: "Een hamer slaat een metalen riet aan. Een capacitieve pickup zet het trillen van het riet om in de kenmerkende elektrische klank.",
    source: {
      name: "Greg Sullivan \xB7 kinwie",
      url: "https://github.com/sfzinstruments/GregSullivan.E-Pianos/blob/8c3e581acda3594b553948ff0222d4f84a698376/Wurlitzer%20EP200/Wurlitzer%20EP200.sfz",
      license: "CC-BY-3.0",
      licenseFile: "recordings/Greg-Sullivan-E-Pianos-CC-BY-3.txt",
      licenseSha256: "e6bc9e9c474700b708f568bac9e5a8a9bcb2b1dad53442f5ba449fcb848b8e76",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/GregSullivan.E-Pianos/8c3e581acda3594b553948ff0222d4f84a698376/LICENSE",
      attribution: "E-Pianos by Greg Sullivan, SFZ mapping by kinwie. CC BY 3.0 Unported, https://creativecommons.org/licenses/by/3.0/. Guitarist Companion adapted attack alignment, levels and SF3 encoding.",
      revision: "8c3e581acda3594b553948ff0222d4f84a698376",
      patchSha256: "05a91bf982204f0ec0c73af6974bb7d18e9f5249d97e7c0f7f3ced1fba4c1d3f"
    },
    file: "wurlitzer-ep200.sf3",
    bytes: 1020190,
    sha256: "46264f833f511d8a6b58cd948d5077c32d8505129e273f9a4664da3e7b90e45f",
    program: 4,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 105,
    range: [
      33,
      92
    ],
    defaultFor: 4,
    aliases: [
      "Wurlitzer",
      "Wurlie",
      "reed electric piano"
    ],
    pitch: "pitched"
  },
  {
    id: "xylophone",
    name: "Xylofoon",
    family: "Gestemd slagwerk",
    category: "idiophone",
    excitation: "Mallets slaan houten staven aan. De stijve staven geven een directe, korte toon met een duidelijk aanslaggeluid.",
    source: {
      name: "Versilian Studios \xB7 VCSL 1.2.2",
      url: "https://github.com/sgossner/VCSL/blob/b6e6ac82d22248edee98a0bde185eb9ef6d439ad/Idiophones/Struck%20Idiophones/Xylophone%20-%20Medium%20Mallets.sfz",
      license: "CC0-1.0",
      licenseFile: "recordings/Versilian-VCSL-CC0.txt",
      licenseSha256: "a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499",
      licenseUrl: "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE",
      revision: "b6e6ac82d22248edee98a0bde185eb9ef6d439ad",
      patchSha256: "c76e97a2144fc93a8a05826713c229ed6093e5116cfdf3574b365f58ef20fda6"
    },
    file: "xylophone.sf3",
    bytes: 201322,
    sha256: "3ae6986b70d8c4d6e5f262e717b3e73d4eedd6c13ee9cf487994ccf82fd25c44",
    program: 13,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 31,
    range: [
      67,
      109
    ],
    defaultFor: 13,
    aliases: [
      "xylophone"
    ],
    techniques: [
      "Middelharde mallets"
    ],
    pitch: "pitched",
    oneShot: true
  },
  {
    id: "yamaha-cp80",
    name: "Elektrische vleugel \xB7 Yamaha CP80",
    family: "Elektromechanische toetsen",
    category: "electrophone",
    excitation: "Vilten hamers slaan echte pianosnaren aan. Pi\xEBzo-elementen nemen de trillingen van de snaren bij de brug op en sturen ze naar de versterker.",
    source: {
      name: "Greg Sullivan \xB7 kinwie",
      url: "https://github.com/sfzinstruments/GregSullivan.E-Pianos/blob/8c3e581acda3594b553948ff0222d4f84a698376/CP80/CP80.sfz",
      license: "CC-BY-3.0",
      licenseFile: "recordings/Greg-Sullivan-E-Pianos-CC-BY-3.txt",
      licenseSha256: "e6bc9e9c474700b708f568bac9e5a8a9bcb2b1dad53442f5ba449fcb848b8e76",
      licenseUrl: "https://raw.githubusercontent.com/sfzinstruments/GregSullivan.E-Pianos/8c3e581acda3594b553948ff0222d4f84a698376/LICENSE",
      attribution: "E-Pianos by Greg Sullivan, SFZ mapping by kinwie. CC BY 3.0 Unported, https://creativecommons.org/licenses/by/3.0/. Guitarist Companion adapted attack alignment, levels and SF3 encoding.",
      revision: "8c3e581acda3594b553948ff0222d4f84a698376",
      patchSha256: "4c9fa22ddebcc56a026e711c0d6a4eef7a20c0905f7c6f482466f040a4fa9c3f"
    },
    file: "yamaha-cp80.sf3",
    bytes: 3930598,
    sha256: "d7f8ea69b15680d5ad5ce5014c49030adb7c195d359130e8cbb37006bb652f51",
    program: 2,
    bankMSB: 112,
    bankLSB: 0,
    patchProgram: 103,
    range: [
      27,
      107
    ],
    defaultFor: 2,
    aliases: [
      "CP80",
      "electric grand",
      "elektrische vleugel"
    ],
    pitch: "pitched"
  }
];

// src/recording-licenses.mjs
var standardLicenses = Object.freeze({
  "CC0-1.0": ["CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"],
  Unlicense: ["The Unlicense", "https://unlicense.org/"],
  "CC-BY-3.0": ["CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/"],
  "CC-BY-4.0": ["CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"],
  MIT: ["MIT", "https://opensource.org/license/mit"]
});
var MS_BASIC_LICENSE_SOURCE = Object.freeze({
  name: "MuseScore Studio 4.6.5 \xB7 MS Basic",
  url: "https://github.com/musescore/MuseScore/tree/v4.6.5/share/sound",
  license: "MIT",
  licenseUrl: "https://github.com/musescore/MuseScore/blob/v4.6.5/share/sound/MS%20Basic_License.md",
  licenseFile: "MS Basic_License.md",
  attribution: "Copyright- en toestemmingsverklaringen behouden. Behoud ook de namen en bijdragen uit MS Basic_License.md, waaronder Frank Wen, Michael Cowgill, S. Christian Collins, Ethan Winer en Michael Schorsch."
});

// src/recording-library.mjs
var RECORDING_CATEGORIES = Object.freeze({
  aerophone: "Aerofonen",
  chordophone: "Chordofonen",
  idiophone: "Idiofonen",
  membranophone: "Membranofonen",
  electrophone: "Elektrofonen"
});
var RECORDING_BANKS = Object.freeze(recording_catalog_default.map((entry) => Object.freeze({
  ...entry,
  label: entry.name,
  file: `recordings/${entry.file}`,
  range: Object.freeze(entry.range),
  aliases: Object.freeze(entry.aliases ?? []),
  techniques: Object.freeze(entry.techniques ?? []),
  source: Object.freeze(entry.source)
})));
var byId = new Map(RECORDING_BANKS.map((bank) => [`gc:${bank.id}`, bank]));
var parents = new Map(RECORDING_BANKS.map((bank) => [bank.id, bank]));
var techniques = new Map(RECORDING_BANKS.filter((bank) => bank.techniqueOf && bank.technique).map((bank) => [`${bank.techniqueOf}:${bank.technique}`, bank]));
var RECORDED_TECHNIQUES = Object.freeze([.../* @__PURE__ */ new Set([
  "arco",
  "fingerstyle",
  "pick-down",
  "pick-up",
  ...RECORDING_BANKS.map((bank) => bank.technique).filter(Boolean)
])]);
for (const bank of RECORDING_BANKS) {
  if (bank.defaultFor !== void 0) byId.set(`0:0:${bank.defaultFor}:0`, bank);
  if (bank.isDrum && bank.id === "acoustic-jazz-drum-kit") {
    for (const program of [0, 32]) byId.set(`0:0:${program}:1`, bank);
  }
}

// src/notation-instrument-data.mjs
var gcea = Object.freeze([67, 60, 64, 69]);
var melodicNotationTypes = [
  ["trumpet-bb", "Trompet in Bes", 56, ["trumpet", "trompet", "tpt", "bb trumpet", "trumpet bb", "trumpet in bb", "bes-trompet", "trompette en si b\xE9mol"], { notationTransposition: "b-flat" }],
  ["trumpet-c", "Trompet in C", 56, ["c trumpet", "trumpet c", "trumpet in c", "c-trompet", "trompette en ut"]],
  ["cornet-bb", "Kornet in Bes", 56, ["cornet", "kornet", "bb cornet", "cornet in bb"], { notationTransposition: "b-flat" }],
  ["flugelhorn-bb", "Bugel in Bes", 56, ["bugel", "flugelhorn", "fl\xFCgelhorn", "flugel horn"], { notationTransposition: "b-flat" }],
  ["tenor-trombone", "Tenortrombone", 57, ["trombone", "tbn", "tenor trombone", "trombone t\xE9nor"]],
  ["bass-trombone", "Bastrombone", 57, ["bass trombone", "bas trombone", "trombone basse", "b tbn", "b trombone"]],
  ["euphonium", "Euphonium", 58, ["euphonium", "tenortuba", "baritonhoorn"]],
  ["contrabass-tuba-c", "Contrabastuba in C", 58, ["contrabass tuba in c", "contrabas tuba", "cc tuba", "c tuba"]],
  ["french-horn-f", "Hoorn in F", 60, ["french horn", "hoorn", "horn in f", "walthoorn", "cor en fa"], { notationTransposition: "f" }],
  ["soprano-sax-bb", "Sopraansaxofoon in Bes", 64, ["soprano saxophone", "soprano sax", "sopraansaxofoon", "sopraansax", "soprano saxophone in bb"], { notationTransposition: "b-flat" }],
  ["alto-sax-eb", "Altsaxofoon in Es", 65, ["alto saxophone", "alto sax", "altsaxofoon", "altsax", "eb alto saxophone", "alto saxophone in eb"], { notationTransposition: "e-flat" }],
  ["tenor-sax-bb", "Tenorsaxofoon in Bes", 66, ["tenor saxophone", "tenor sax", "tenorsaxofoon", "tenorsax", "bb tenor saxophone", "tenor saxophone in bb"], { notationTransposition: "b-flat-low" }],
  ["baritone-sax-eb", "Baritonsaxofoon in Es", 67, ["baritone saxophone", "baritone sax", "baritonsaxofoon", "baritonsax", "eb baritone saxophone", "baritone saxophone in eb"], { notationTransposition: "e-flat-low" }],
  ["saxello-bb", "Saxello in Bes", 64, ["saxello", "saxello in bb"], { notationTransposition: "b-flat" }],
  ["clarinet-bb", "Klarinet in Bes", 71, ["klarinet", "clarinet", "bb clarinet", "clarinet bb", "clarinet in bb", "clarinette en si b\xE9mol"], { notationTransposition: "b-flat" }],
  ["clarinet-eb", "Klarinet in Es", 71, ["eb clarinet", "clarinet eb", "clarinet in eb", "e-flat clarinet"], { notationTransposition: "e-flat-high" }],
  ["clarinet-a", "Klarinet in A", 71, ["a clarinet", "clarinet a", "clarinet in a", "clarinette en la"], { notationTransposition: "a" }],
  ["bass-clarinet-bb", "Basklarinet in Bes", 71, ["basklarinet", "bass clarinet", "bass clarinet in bb", "clarinette basse"], { notationTransposition: "b-flat-low" }],
  ["alto-flute-g", "Altfluit in G", 73, ["altfluit", "alto flute", "alto flute in g", "g alto flute"], { notationTransposition: "g" }],
  ["bass-flute-c", "Basfluit in C", 73, ["basfluit", "bass flute", "bass flute in c"], { writtenOctaveShift: 12 }],
  ["english-horn", "Althobo", 69, ["english horn", "cor anglais", "corno inglese"], { notationTransposition: "f" }],
  ["contrabassoon", "Contrafagot", 70, ["contrabassoon", "double bassoon", "contrafagotto"], { writtenOctaveShift: 12 }],
  ["piccolo-c", "Piccolo in C", 72, ["piccolo", "kleine dwarsfluit"], { writtenOctaveShift: -12 }],
  ["recorder-contrabass", "Contrabasblokfluit", 74, ["contrabass recorder", "great bass recorder"], { clef: "bass" }],
  ["recorder-bass", "Basblokfluit in F", 74, ["bass recorder", "basblokfluit"], { clef: "bass" }],
  ["recorder-alto", "Altblokfluit in F", 74, ["alto recorder", "treble recorder", "altblokfluit"]],
  ["recorder-tenor", "Tenorblokfluit in C", 74, ["tenor recorder", "tenorblokfluit"]],
  ["ukulele-concert-kala", "Concertukulele", 24, ["concert ukulele", "concertukelele", "ukulele concert"], { tuning: gcea, instrument: "other", family: "Tokkelinstrumenten" }],
  ["ukulele-tenor", "Tenorukulele", 24, ["ukulele", "ukelele", "tenor ukulele", "tenor uke", "tenorukelele"], { tuning: gcea, instrument: "other", family: "Tokkelinstrumenten" }],
  ["classical-nylon-guitar", "Klassieke gitaar", 24, ["nylongitaar", "classical guitar", "nylon guitar"]],
  ["acoustic-steel-string-guitar", "Staalsnarige akoestische gitaar", 25, ["steel string guitar", "western gitaar"]],
  ["electric-guitar-fsbs-distortion-1", "Elektrische gitaar \xB7 Distortion 1", 30, ["electric guitar distortion 1"]],
  ["upright-piano-yamaha", "Staande piano", 1, ["upright piano", "pianino"], { staves: 2 }],
  [
    "guitar-banjo-sx",
    "Zessnarige gitaarbanjo",
    105,
    ["guitar banjo", "guitar-banjo", "ganjo", "banjitar", "6-string banjo"],
    { instrument: "guitar", family: "Tokkelinstrumenten" }
  ],
  ["mandolin", "Mandoline", 25, ["mandolin", "mandolino"], { instrument: "other", family: "Tokkelinstrumenten", tuning: [55, 62, 69, 76] }],
  ["lute", "Luit", 24, ["lute", "renaissance lute", "luth"], { instrument: "other", family: "Tokkelinstrumenten" }],
  ["bagpipe-g", "Doedelzak in G \xB7 Dubois\u2013Geris", 109, ["bagpipe in g", "doedelzak in g", "dubois geris"]],
  ["highland-bagpipe", "Schotse Highlanddoedelzak", 109, ["scottish bagpipe", "great highland bagpipe", "highland bagpipe", "highland pipes"]],
  ["lever-harp", "Keltische haakharp", 46, ["folk harp", "celtic harp", "lever harp", "keltische harp"]],
  ["dan-tranh", "\u0110\xE0n tranh", 107, ["vietnamese citer", "vietnamese zither"]],
  ["strumstick", "Strumstick", 25, [], { instrument: "other", family: "Tokkelinstrumenten" }],
  ["psaltery-plucked", "Getokkeld psalterium", 15, ["plucked psaltery", "getokkeld psalterium"], { family: "Tokkelinstrumenten" }],
  ["psaltery-bowed", "Gestreken psalterium", 110, ["bowed psaltery", "gestreken psalterium"], { family: "Strijkers" }],
  ["didgeridoo", "Didgeridoo", 109, ["didjeridu"], { family: "Houtblazers" }],
  ["balafon", "Balafoon", 12, ["balafon"]],
  ["hand-chimes", "Handchimes", 14, ["hand chimes", "handklokken"]],
  ["wine-glasses", "Glasharp", 92, ["wine glasses", "musical glasses", "glass harp", "zingende wijnglazen"], { family: "Gestemd slagwerk" }],
  ["mbira-dzavadzimu", "Mbira dzavadzimu", 108, ["mbira", "nyamaropa"]],
  ["mbira-mavembe", "Mbira mavembe", 108, ["gandanga"]],
  ["nyunga-nyunga", "Nyunga nyunga", 108, ["nyunga-nyunga"]],
  ["harmonica-diatonic-c", "Diatonische mondharmonica in C", 22, ["bluesharp c", "diatonic harmonica in c"]],
  ["harmonica-diatonic-f", "Diatonische mondharmonica in F", 22, ["bluesharp f", "diatonic harmonica in f"]]
];
var notationMusicXmlSounds = {
  "gm:6": "keyboard.harpsichord",
  "gm:40": "strings.violin",
  "gm:41": "strings.viola",
  "gm:42": "strings.cello",
  "gm:43": "strings.contrabass",
  "gm:46": "pluck.harp",
  "gm:47": "drum.timpani",
  "gm:68": "wind.reed.oboe",
  "gm:70": "wind.reed.bassoon",
  "gm:73": "wind.flutes.flute",
  "gm:74": "wind.flutes.recorder",
  "gm:9": "pitched-percussion.glockenspiel",
  "gm:11": "pitched-percussion.vibraphone",
  "gm:12": "pitched-percussion.marimba",
  "gm:13": "pitched-percussion.xylophone",
  "gm:14": "pitched-percussion.tubular-bells",
  "gm:109": "wind.pipes.bagpipes",
  "drum-kit": "drum.group.set",
  "bass-drum-orchestral": "drum.bass-drum",
  "snare-drum": "drum.snare-drum",
  bongos: "drum.bongo",
  conga: "drum.conga",
  cajon: "drum.cajon",
  darbuka: "drum.darabuka",
  "frame-drum": "drum.frame-drum",
  "hi-hat": "metal.hi-hat",
  gong: "metal.gong",
  triangle: "metal.triangle",
  flexatone: "metal.flexatone",
  cabasa: "rattle.cabasa",
  vibraslap: "rattle.vibraslap",
  ratchet: "rattle.ratchet",
  "shaker-large": "rattle.shaker",
  tambourine: "drum.tambourine",
  "slit-drum": "drum.slit-drum",
  claves: "wood.claves",
  guiro: "wood.guiro",
  slapstick: "wood.slapstick",
  woodblock: "wood.wood-block",
  balafon: "pitched-percussion.balafon",
  "hand-chimes": "pitched-percussion.handchimes",
  "wine-glasses": "pitched-percussion.crystal-glasses",
  "trumpet-bb": "brass.trumpet.bflat",
  "trumpet-c": "brass.trumpet.c",
  "cornet-bb": "brass.cornet",
  "flugelhorn-bb": "brass.flugelhorn",
  "tenor-trombone": "brass.trombone.tenor",
  "bass-trombone": "brass.trombone.bass",
  euphonium: "brass.euphonium",
  "french-horn-f": "brass.french-horn",
  "contrabass-tuba-c": "brass.tuba",
  didgeridoo: "brass.didgeridoo",
  "soprano-sax-bb": "wind.reed.saxophone.soprano",
  "alto-sax-eb": "wind.reed.saxophone.alto",
  "tenor-sax-bb": "wind.reed.saxophone.tenor",
  "baritone-sax-eb": "wind.reed.saxophone.baritone",
  "clarinet-bb": "wind.reed.clarinet.bflat",
  "clarinet-eb": "wind.reed.clarinet.eflat",
  "clarinet-a": "wind.reed.clarinet.a",
  "bass-clarinet-bb": "wind.reed.clarinet.bass",
  "english-horn": "wind.reed.english-horn",
  contrabassoon: "wind.reed.contrabassoon",
  "alto-flute-g": "wind.flutes.flute.alto",
  "bass-flute-c": "wind.flutes.flute.bass",
  "piccolo-c": "wind.flutes.flute.piccolo",
  "recorder-contrabass": "wind.flutes.recorder.contrabass",
  "recorder-bass": "wind.flutes.recorder.bass",
  "recorder-alto": "wind.flutes.recorder.alto",
  "recorder-tenor": "wind.flutes.recorder.tenor",
  "ukulele-tenor": "pluck.ukulele",
  "ukulele-concert-kala": "pluck.ukulele",
  "lever-harp": "pluck.celtic-harp",
  "classical-nylon-guitar": "pluck.guitar.nylon-string",
  "acoustic-steel-string-guitar": "pluck.guitar.steel-string",
  "guitar-banjo-sx": "pluck.guitjo",
  mandolin: "pluck.mandolin",
  lute: "pluck.lute",
  "bagpipe-g": "wind.pipes.bagpipes",
  "highland-bagpipe": "wind.pipes.highland",
  "dan-tranh": "pluck.dan-tranh",
  "psaltery-plucked": "pluck.psaltery"
};
var percussionNotationTypes = [
  ["bass-drum-orchestral", "Grote trom", 36, ["bass drum", "concert bass drum", "orkestbasdrum", "bassdrum", "gran cassa"]],
  ["snare-drum", "Kleine trom", 38, ["snare", "snare drum", "snaredrum", "side drum", "caisse claire"]],
  ["rope-tension-snare", "Touwgespannen snaredrum", 38, ["rope tension snare", "rope tension snare drum"]],
  ["hand-claps", "Handklap", 39, ["hand clap", "handclap", "hand claps", "handklappen"]],
  ["hi-hat", "Hi-hat", 42, ["hihat", "closed hi hat"]],
  ["tom-low", "Lage tom", 45, ["low tom", "floor tom", "tom laag"]],
  ["tom-high", "Hoge tom", 50, ["high tom", "rack tom", "tom hoog"]],
  ["clash-cymbals", "Handbekkens", 49, ["crash cymbals", "clash cymbals", "orkestbekkens", "paar bekkens"]],
  ["suspended-cymbal", "Hangend bekken", 49, ["suspended cymbal"]],
  ["tambourine", "Tamboerijn", 54, ["tambourine", "tambourin"]],
  ["cowbell", "Koebel", 56, ["cowbell", "cow bell"]],
  ["vibraslap", "Vibraslap", 58, ["vibra slap"]],
  ["bongos", "Bongo\u2019s", 60, ["bongo", "bongos"]],
  ["conga", "Conga", 63, ["congas"]],
  ["quinto", "Quinto", 62, ["quinto conga"]],
  ["tumba", "Tumba", 64, ["tumbadora", "tumba conga"]],
  ["agogo", "Agog\xF4", 67, ["agog\xF4 bel", "double agogo"]],
  ["cabasa", "Cabasa", 69, []],
  ["guiro", "G\xFCiro", 73, ["scraper"]],
  ["claves", "Claves", 75, ["clave"]],
  ["woodblock", "Woodblock", 76, ["wood block", "houtblok"]],
  ["triangle", "Triangel", 81, ["triangle", "open triangle", "traingel"]],
  ["shaker-small", "Kleine shaker", 82, ["small shaker"]],
  ["shaker-large", "Grote shaker", 82, ["shaker", "large shaker"]],
  ["sleigh-bells", "Sleebellen", 83, ["sleigh bells", "jingle bells"]],
  ["bell-tree", "Bell tree", 84, ["bellenboom"]],
  ["gong", "Gong", 52, ["tam tam", "tamtam"]],
  ["finger-cymbals", "Vingerbekkens", 81, ["finger cymbals", "zills", "zils"]],
  ["slapstick", "Slagzweep", 76, ["slapstick", "whip"]],
  ["anvil", "Aambeeld", 76, ["anvil"]],
  ["ratchet", "Ratel", 73, ["ratchet", "rattle"]],
  ["flexatone", "Flexaton", 58, ["flexatone"]],
  ["slit-drum", "Spleettrommel", 76, ["slit drum", "log drum"]],
  ["ocean-drum", "Oceaantrommel", 82, ["ocean drum"]],
  ["cajon", "Caj\xF3n", 38, ["caj\xF3n drum"]],
  ["darbuka", "Darbuka", 63, ["darbouka", "doumbek", "doumbec"]],
  ["frame-drum", "Lijsttrom", 64, ["frame drum"]]
];

// src/instruments.mjs
var families = [
  ["Piano en toetsen", ["Akoestische piano", "Heldere piano", "Elektrische vleugel", "Honky-tonkpiano", "Elektrische piano", "Elektrische piano 2", "Klavecimbel", "Clavinet"]],
  ["Gestemd slagwerk", ["Celesta", "Klokkenspel", "Speeldoos", "Vibrafoon", "Marimba", "Xylofoon", "Buisklokken", "Dulcimer"]],
  ["Orgel en accordeon", ["Toonwielorgel", "Slagorgel", "Rockorgel", "Kerkorgel", "Rietorgel", "Accordeon", "Mondharmonica", "Tango-accordeon"]],
  ["Gitaar", ["Klassieke gitaar", "Akoestische gitaar", "Jazzgitaar", "Schone elektrische gitaar", "Gedempte gitaar", "Overstuurde gitaar", "Distortiongitaar", "Gitaarflageoletten"]],
  ["Bas", ["Contrabas pizzicato", "Elektrische bas", "Elektrische bas plectrum", "Fretloze bas", "Slapbas", "Slapbas 2", "Synthbas", "Synthbas 2"]],
  ["Strijkers", ["Viool", "Altviool", "Cello", "Contrabas arco", "Tremolostrijkers", "Pizzicatostrijkers", "Orkestharp", "Pauken"]],
  ["Ensembles en stemmen", ["Strijkersensemble", "Strijkersensemble 2", "Synthstrijkers", "Synthstrijkers 2", "Koor aah", "Stem ooh", "Synthstem", "Orkestaccent"]],
  ["Koperblazers", ["Trompet", "Trombone", "Tuba", "Gedempte trompet", "Hoorn", "Koperensemble", "Synthkoper", "Synthkoper 2"]],
  ["Saxofoon en houtblazers", ["Sopraansaxofoon", "Altsaxofoon", "Tenorsaxofoon", "Baritonsaxofoon", "Hobo", "Althobo", "Fagot", "Klarinet"]],
  ["Fluiten", ["Piccolo", "Dwarsfluit", "Blokfluit", "Panfluit", "Flesfluit", "Shakuhachi", "Fluittoon", "Ocarina"]],
  ["Synthsoloklanken", ["Blokgolf", "Zaagtand", "Calliope", "Chiff", "Charang", "Solostem", "Kwinten", "Bas en lead"]],
  ["Synthachtergronden", ["New age", "Warm", "Polysynth", "Koor", "Strijkklank", "Metaalklank", "Halo", "Sweep"]],
  ["Klankeffecten", ["Regen", "Soundtrack", "Kristal", "Atmosfeer", "Helderheid", "Goblinklank", "Echo", "Sciencefiction"]],
  ["Wereldinstrumenten", ["Sitar", "Banjo", "Shamisen", "Koto", "Kalimba", "Doedelzak", "Fiddle", "Shanai"]],
  ["Slagwerkklanken", ["Belletjes", "Agogo", "Steeldrums", "Woodblock", "Taiko", "Melodische tom", "Synthdrum", "Omgekeerd bekken"]],
  ["Omgeving en effecten", ["Gitaarvingergeluid", "Ademgeluid", "Zee", "Vogel", "Telefoon", "Helikopter", "Applaus", "Pistoolschot"]]
];
var INSTRUMENTS = Object.freeze(families.flatMap(([family2, names], group3) => names.map((name, index) => Object.freeze({ program: group3 * 8 + index, name, family: family2 }))));
var INSTRUMENT_FAMILIES = Object.freeze(families.map(([name]) => name));
function playbackInstrument(program = 24) {
  if (!Number.isInteger(program) || program < 0 || program > 127) throw Error("Kies een instrument uit de klankenbibliotheek.");
  return INSTRUMENTS[program];
}
var CLEFS = Object.freeze(["treble", "bass", "alto", "tenor", "percussion"]);
var DEFAULT_GUITAR_TUNING = Object.freeze([40, 45, 50, 55, 59, 64]);
var DEFAULT_BASS_TUNING = Object.freeze([28, 33, 38, 43]);
var defaultClef = (program) => program === 41 ? "alto" : [32, 33, 34, 35, 36, 37, 38, 39, 42, 43, 47, 57, 58, 70].includes(program) ? "bass" : "treble";
var defaultKind = (program) => program >= 24 && program <= 31 ? "guitar" : program >= 32 && program <= 39 ? "bass" : "other";
var banksById = new Map(RECORDING_BANKS.map((bank) => [bank.id, bank]));
var defaultBanks = new Map(RECORDING_BANKS.filter((bank) => bank.defaultFor !== void 0).map((bank) => [bank.defaultFor, bank]));
var pizzicatoBass = banksById.get("double-bass-pizzicato");
if (pizzicatoBass && !defaultBanks.has(32)) defaultBanks.set(32, pizzicatoBass);
var gmAliases = {
  0: ["piano", "grand piano", "vleugel", "concert grand", "pianoforte"],
  1: ["upright piano", "staande piano"],
  2: ["electric grand piano", "cp80"],
  3: ["honky tonk piano"],
  4: ["electric piano", "rhodes", "wurlitzer", "e piano"],
  5: ["fm piano", "dx piano"],
  6: ["harpsichord", "cembalo"],
  7: ["clavinet"],
  8: ["celesta", "celeste"],
  9: ["glockenspiel", "orchestral bells", "bells"],
  10: ["music box"],
  11: ["vibraphone", "vibes"],
  13: ["xylophone"],
  14: ["tubular bells", "orchestral chimes"],
  15: ["dulcimer"],
  16: ["drawbar organ", "hammond"],
  19: ["pipe organ", "church organ"],
  21: ["accordion", "accord\xE9on"],
  22: ["harmonica", "mouth organ"],
  23: ["bandoneon"],
  24: ["guitar", "gitaar", "guitare", "gitarre", "guitarra"],
  25: ["steel guitar", "steel string acoustic", "acoustic guitar", "akoestische gitaar"],
  26: ["jazz electric guitar", "jazz guitar", "elektrische jazzgitaar"],
  27: ["electric guitar", "clean electric guitar", "elektrische gitaar", "clean guitar"],
  28: ["muted electric guitar", "muted guitar"],
  29: ["overdriven guitar", "overdrive guitar", "overdriven electric guitar", "overdrive gitaar"],
  30: ["distortion guitar", "distorted guitar", "distorted electric guitar"],
  31: ["guitar harmonics"],
  32: ["acoustic bass", "pizzicato bass", "contrabas pizz"],
  33: ["electric bass", "bass guitar", "basgitaar", "electric bass finger", "fingered bass"],
  34: ["electric bass pick", "picked bass"],
  35: ["fretless bass"],
  36: ["slap bass"],
  40: ["violin", "violino", "violon"],
  41: ["viola", "bratsche"],
  42: ["violoncello", "violoncelle"],
  43: ["double bass", "string bass", "contrabass", "contrabas", "upright bass", "contrebasse", "kontrabass", "contrabasso"],
  46: ["harp", "concert harp", "pedal harp", "pedaalharp"],
  47: ["timpani", "kettledrum", "keteltrom"],
  59: ["muted trumpet", "trumpet muted", "sourdine trumpet"],
  60: ["horn in eb", "horn in es"],
  61: ["brass section"],
  68: ["oboe", "haubois", "hautbois"],
  70: ["bassoon", "basson", "fagott"],
  73: ["flute", "fluit", "flute in c", "concert flute"],
  74: ["recorder", "soprano recorder", "sopraanblokfluit"],
  75: ["pan flute", "panpipes"],
  105: ["banjo"],
  109: ["bagpipes", "bagpipe", "doedelzak"],
  114: ["steel drum", "steel pan", "steelpan"],
  115: ["woodblock effect"],
  116: ["taiko drum"]
};
function notationType(id, name, program, aliases, options = {}) {
  const { percussion = false, ...rest } = options, bank = banksById.get(id) ?? (id.startsWith("gm:") ? defaultBanks.get(program) : void 0);
  return Object.freeze({
    id,
    name,
    program,
    percussion,
    family: percussion ? "Ongestemd slagwerk" : INSTRUMENTS[program].family,
    instrument: percussion ? "drums" : defaultKind(program),
    clef: percussion ? "percussion" : defaultClef(program),
    recorded: Boolean(bank),
    ...bank ? { presetId: "gc:" + bank.id } : {},
    ...rest,
    aliases: Object.freeze(aliases)
  });
}
var NOTATION_INSTRUMENTS = Object.freeze([
  ...INSTRUMENTS.map(({ name, program }) => notationType(
    "gm:" + program,
    name,
    program,
    gmAliases[program] ?? [],
    program === 0 ? { staves: 2 } : program === 43 ? { writtenOctaveShift: 12 } : {}
  )),
  notationType(
    "drum-kit",
    "Drumstel",
    0,
    ["drums", "drumkit", "drum set", "drum kit", "drumset", "percussion", "batterie", "slagwerk"],
    { percussion: true, defaultDrumPitch: 38, presetId: "0:0:0:1", recorded: true }
  ),
  ...melodicNotationTypes.map(([id, name, program, aliases, options]) => notationType(id, name, program, aliases, options)),
  ...percussionNotationTypes.map(([id, name, defaultDrumPitch, aliases]) => notationType(
    id,
    name,
    0,
    aliases,
    { percussion: true, defaultDrumPitch }
  ))
]);
var notationById = new Map(NOTATION_INSTRUMENTS.map((type) => [type.id, type]));
var notationInstrument = (id) => notationById.get(id);
var notationInstrumentSound = (id) => Object.hasOwn(notationMusicXmlSounds, id) ? notationMusicXmlSounds[id] : void 0;
function nameKey(name) {
  return String(name ?? "").toLowerCase().normalize("NFKD").replace(new RegExp("\\p{Diacritic}", "gu"), "").replaceAll("\u0111", "d").replaceAll("\u266D", "b").replaceAll("\u266F", "#").replace(/['’]/g, "").replace(/[^a-z0-9#]+/g, " ").trim().replace(/^\d+(?:st|nd|rd|th)?\s+/, "").replace(/\s+\d+\s*$/, "");
}
var notationByName = /* @__PURE__ */ new Map();
for (const type of NOTATION_INSTRUMENTS) for (const name of [type.name, ...type.aliases]) notationByName.set(nameKey(name), type);
for (const type of NOTATION_INSTRUMENTS) for (const alias of banksById.get(type.id)?.aliases ?? []) {
  const key2 = nameKey(alias);
  if (!notationByName.has(key2)) notationByName.set(key2, type);
}
function notationInstrumentFromName(name) {
  const key2 = nameKey(name).replace(/\b([a-g]) flat\b/g, "$1b").replace(/\b([a-g]) sharp\b/g, "$1#");
  return notationByName.get(key2) ?? notationByName.get(key2.replace(/\s+([a-g]b?)$/, " in $1")) ?? notationByName.get(nameKey(String(name ?? "").replace(/\([^)]*\)\s*$/, "")));
}
function instrumentProgramFromName(name) {
  return notationInstrumentFromName(name)?.program;
}
var notationBySound = new Map(Object.entries(notationMusicXmlSounds).map(([id, sound]) => [sound, notationInstrument(id)]));
notationBySound.set("pluck.ukulele", notationInstrument("ukulele-tenor"));
notationBySound.set("brass.trumpet", notationInstrument("trumpet-bb"));
notationBySound.set("brass.trombone", notationInstrument("tenor-trombone"));
notationBySound.set("wind.reed.clarinet", notationInstrument("clarinet-bb"));
notationBySound.set("wind.pipes.bagpipes", notationInstrument("gm:109"));
var genericInstrumentLabels = /* @__PURE__ */ new Set(["trumpet", "trompet", "tpt", "trombone", "tbn", "clarinet", "klarinet"]);
function instrumentNameChoice(instrumentName, partName) {
  const listed = notationInstrumentFromName(instrumentName), part = notationInstrumentFromName(partName);
  if (!listed) return part;
  const sameProgram = part?.program === listed.program && part?.percussion === listed.percussion;
  return sameProgram && (listed.id.startsWith("gm:") || genericInstrumentLabels.has(nameKey(instrumentName))) ? part : listed;
}
function notationInstrumentFromMusicXml({ instrumentName, partName, sound, program, percussion = false }) {
  const named = instrumentNameChoice(instrumentName, partName);
  const described = notationBySound.get(sound?.toLowerCase().trim());
  if (described && (!percussion || described.percussion)) {
    return named && (notationInstrumentSound(named.id) === notationInstrumentSound(described.id) || described.id.startsWith("gm:") && described.program === named.program) ? named : described;
  }
  if (named && (!percussion || named.percussion) && (program === void 0 || named.program === program || named.percussion && percussion)) return named;
}
function normalizeClef(value2, { line, percussion = false, program = 0 } = {}) {
  if (percussion) return "percussion";
  if (CLEFS.includes(value2)) return value2;
  if (value2 === "F") return "bass";
  if (value2 === "C") return Number(line) === 4 ? "tenor" : "alto";
  if (value2 === "G" || value2 === "TAB") return "treble";
  return defaultClef(program);
}
function instrumentDefinition(part = {}, settings = {}) {
  const type = notationInstrument(part.instrumentType);
  const percussion = part.instrument === "drums" || part.percussion === true || part.channel === 9 || Boolean(type?.percussion);
  const program = part.program ?? part.midiProgram ?? type?.program ?? (part.instrument === "guitar" ? 24 : part.instrument === "bass" ? 33 : instrumentProgramFromName(part.name) ?? 0);
  if (!Number.isInteger(program) || program < 0 || program > 127) throw Error("Kies een GM-instrument van 0 tot en met 127.");
  const kind = type?.instrument ?? part.instrument ?? "other", preferredTuning = Array.isArray(part.tuning) ? part.tuning : type?.tuning;
  const tuning = preferredTuning ? [...preferredTuning] : kind === "guitar" ? [...DEFAULT_GUITAR_TUNING] : kind === "bass" ? [...DEFAULT_BASS_TUNING] : [];
  const guitarCapable = !percussion && kind === "guitar" && tuning.length === 6;
  const tabCapable = !percussion && tuning.length >= 1 && tuning.length <= 12 && tuning.every((n) => Number.isInteger(n) && n >= 0 && n <= 127);
  const clef = normalizeClef(settings.clef ?? part.clef ?? type?.clef, { line: settings.clefLine ?? part.clefLine, percussion, program });
  const [clefSign, clefLine] = { treble: ["G", 2], bass: ["F", 4], alto: ["C", 3], tenor: ["C", 4], percussion: ["percussion", 2] }[clef];
  const writtenOctaveShift = percussion ? 0 : settings.writtenOctaveShift ?? part.writtenOctaveShift ?? type?.writtenOctaveShift ?? (kind === "guitar" ? 12 : 0);
  if (!Number.isInteger(writtenOctaveShift) || writtenOctaveShift % 12 || Math.abs(writtenOctaveShift) > 24) throw Error("Kies een geschreven octaafverschuiving van -24, -12, 0, 12 of 24.");
  return {
    instrument: percussion ? "drums" : kind,
    program,
    percussion,
    channel: percussion ? 9 : 0,
    clef,
    clefSign,
    clefLine,
    writtenOctaveShift,
    stringCount: tuning.length,
    tuning,
    tabCapable,
    guitarCapable,
    name: part.name || type?.name || playbackInstrument(program).name,
    ...type ? { instrumentType: type.id, recordingPreset: type.presetId, defaultDrumPitch: part.defaultDrumPitch ?? type.defaultDrumPitch } : {}
  };
}
function instrumentPlaybackPreset(part = {}) {
  const definition = instrumentDefinition(part);
  if (definition.recordingPreset) return definition.recordingPreset;
  if (definition.instrumentType && !definition.instrumentType.startsWith("gm:")) return "gc:" + definition.instrumentType;
  return definition.percussion ? PLAYBACK_PRESETS.find((p) => p.isDrum)?.id ?? "128:0:0:1" : definition.program;
}
var PLAYBACK_PRESETS = Object.freeze(sound_presets_default.map((preset) => Object.freeze({
  ...preset,
  family: preset.isDrum ? "Drumstellen en slagwerk" : INSTRUMENTS[preset.program].family,
  label: preset.isDrum ? `Drumstel \xB7 ${preset.name}` : preset.bankMSB === 0 && preset.bankLSB === 0 ? INSTRUMENTS[preset.program].name : `${INSTRUMENTS[preset.program].name} \xB7 ${preset.name}`
})));
var presetsById = new Map(PLAYBACK_PRESETS.map((preset) => [preset.id, preset]));
var RECORDED_PRESETS = Object.freeze(RECORDING_BANKS.map((bank) => Object.freeze({
  id: `gc:${bank.id}`,
  program: bank.program,
  name: bank.name,
  label: bank.name,
  family: bank.family,
  bankMSB: 0,
  bankLSB: 0,
  isDrum: bank.isDrum === true,
  recorded: true
})));
for (const preset of RECORDED_PRESETS) presetsById.set(preset.id, preset);
function playbackPreset(value2 = 24) {
  const id = Number.isInteger(value2) ? `0:0:${playbackInstrument(value2).program}:0` : value2;
  const preset = presetsById.get(id === "gc:trumpet:harmon" ? "0:0:59:0" : id);
  if (preset) return preset;
  if (typeof id === "string" && id.startsWith("ms-basic:")) {
    const generic = presetsById.get(id.slice("ms-basic:".length));
    if (generic && !generic.recorded) return { ...generic, id, generic: true, label: `${generic.label} \xB7 MS Basic` };
  }
  if (typeof id === "string" && /^gc:[a-z0-9][a-z0-9-]{0,99}$/.test(id)) {
    const name = id.slice(3).replaceAll("-", " ");
    return { id, name, label: name, unavailable: true };
  }
  throw Error("Kies een bestaande instrumentklank uit de bibliotheek.");
}
var SOUND_LIBRARY = Object.freeze({
  name: "MS Basic",
  source: "MuseScore Studio 4.6.5",
  license: "MIT",
  synthesizer: "SpessaSynth 4.4.0",
  synthesizerLicense: "Apache-2.0",
  programs: 128,
  presets: PLAYBACK_PRESETS.length,
  sha256: "5ea2375e8bd7d8e71def1036978c1621e85b66934169b6a2744b27b9b3c2d99c"
});

// src/recording-gain.json
var recording_gain_default = {
  "acoustic-jazz-drum-kit": 8.9,
  "acoustic-steel-string-guitar": 10,
  agogo: 0.9,
  "alto-flute-g": -0.5,
  "alto-sax-eb-vibrato": -0.3,
  "alto-sax-eb": -0.2,
  anvil: 0.5,
  "bagpipe-g": 2.8,
  balafon: 2.8,
  "baritone-sax-eb": -0.8,
  "bass-clarinet-bb": -0.5,
  "bass-drum-orchestral": 5.1,
  "bass-flute-c": -0.2,
  "bass-trombone": 0.5,
  bassoon: 0.2,
  "bell-tree": -1,
  bongos: 4.5,
  "button-accordion-hohner": -0.8,
  cabasa: 3.6,
  cajon: 5.7,
  "cello-pizzicato": 6.6,
  cello: -1.4,
  "chamber-organ": -6.8,
  "clarinet-bb": -1.1,
  "clarinet-eb": -0.9,
  "clash-cymbals": 0.4,
  "classical-nylon-guitar-pick": 11,
  "classical-nylon-guitar": 16,
  claves: 2.3,
  "concert-harp": 0.9,
  conga: 4.6,
  "contrabass-tuba-c": 1.7,
  cowbell: 2.6,
  "dan-tranh": 2.6,
  darbuka: 3.8,
  didgeridoo: 4.9,
  "double-bass-pizzicato": 7.5,
  "double-bass": 0.7,
  "electric-bass-jazz": 7.5,
  "electric-bass-rbx-pick": 5.7,
  "electric-bass-rbx": 6.1,
  "electric-guitar-fsbs-clean": 1.7,
  "electric-guitar-fsbs-distortion-1": 2.9,
  "electric-guitar-fsbs-distortion-2": 0.2,
  "electric-guitar-fsbs-jazz": 2.5,
  "finger-cymbals": 0.4,
  flexatone: 1.9,
  "flute-c-vibrato": -1.1,
  "flute-c": -1,
  "fm-clavisynth": 0.9,
  "fm-electric-piano": 1.6,
  "fm-piano-1": 1.9,
  "frame-drum": 3.5,
  "french-horn-f": -0.3,
  glockenspiel: 0.8,
  gong: 1.4,
  "grand-piano-kawai": 1.5,
  "grand-piano-steinway-b": 2.1,
  guiro: 2.5,
  "guitar-banjo-sx": 5.1,
  "hand-chimes": 1.6,
  "hand-claps": 6.8,
  "harmonica-chromatic": -2.8,
  "harmonica-diatonic-c": -3.9,
  "harmonica-diatonic-f": -4.8,
  "harpsichord-english": -5.2,
  "harpsichord-flemish": -5.4,
  "harpsichord-french": -5,
  "harpsichord-italian": -4.7,
  "hi-hat": 1.2,
  "hohner-pianet-t": -4.8,
  "kalimba-ke": 4.8,
  "kalimba-tz": 4.1,
  "lever-harp": 1.4,
  marimba: 2.9,
  "mbira-dzavadzimu": 2.5,
  "mbira-mavembe": 2.6,
  "nyunga-nyunga": 3,
  oboe: -2.2,
  "ocarina-alto": 0.2,
  "ocarina-small": -1.1,
  "ocean-drum": 9.1,
  "piccolo-c-staccato": 3.3,
  "piccolo-c": -1.9,
  "pipe-organ": -9.5,
  "psaltery-bowed": -1.1,
  "psaltery-plucked": 1.4,
  quinto: 4.6,
  ratchet: -0.7,
  "recorder-alto": -0.2,
  "recorder-bass": 0.2,
  "recorder-soprano": 0.4,
  "recorder-tenor": 0.3,
  "rope-tension-snare": 4.7,
  "saxello-bb": -1.9,
  "shaker-large": 1.8,
  "shaker-small": 4.5,
  slapstick: 8.5,
  "sleigh-bells": -1.3,
  "slit-drum": 4.6,
  "snare-drum": 3.7,
  "soprano-sax-bb-vibrato": -1.1,
  "soprano-sax-bb": -1.1,
  "steelpan-c-tenor": 3.5,
  strumstick: 2,
  "suspended-cymbal": 9.3,
  tambourine: -0.1,
  "tenor-sax-bb": -2.1,
  "tenor-trombone": -0.6,
  timpani: 4.5,
  "tom-high": 2.5,
  "tom-low": 1.9,
  triangle: 2,
  "trumpet-bb": -2.1,
  "trumpet-c": -2.7,
  "tubular-bells": -0.9,
  tumba: 5.2,
  "ukulele-concert-kala": 3.1,
  "ukulele-tenor": 3.6,
  "upright-piano-knight": 1.2,
  "upright-piano-yamaha": 2.4,
  "vibraphone-bowed": 7,
  vibraphone: -0.7,
  vibraslap: 0.1,
  "viola-pizzicato": 7.5,
  viola: -0.1,
  "violin-pizzicato": 7,
  violin: -1,
  "wine-glasses": -1.7,
  woodblock: 2.8,
  "wurlitzer-ep200": -5.4,
  xylophone: 0.2,
  "yamaha-cp80": -4.9
};

// src/recording-gain.mjs
var gains = new Map(Object.entries(recording_gain_default).map(([id, level]) => [id, 10 ** (level / 20)]));

// src/core/tempo.ts
var EPS3 = 1e-7;
var validTransition = (value2) => value2 === void 0 || value2 === "step" || value2 === "linear";
var mark = (beat2, bpm, transition, extra = {}) => ({ beat: beat2, bpm, ...transition === void 0 ? {} : { transition }, ...extra });
function scoreTempoPoints(score) {
  if (!Number.isFinite(score?.tempo) || score.tempo <= 0) throw new Error("De partij heeft geen geldig begintempo.");
  const points = /* @__PURE__ */ new Map([[0, { beat: 0, bpm: score.tempo }]]);
  if (!Array.isArray(score.tempoMap ?? [])) throw new Error("De tempowisselingen van de bron zijn ongeldig.");
  for (const row of score.tempoMap ?? []) {
    if (!row || !Number.isFinite(row.beat) || row.beat < 0 || !Number.isFinite(row.bpm) || row.bpm <= 0 || !validTransition(row.transition) || row.beforeBpm !== void 0 && (!Number.isFinite(row.beforeBpm) || row.beforeBpm <= 0 || row.transition !== "linear"))
      throw new Error("Een bronwisseling heeft geen geldige positie, overgang of tempo.");
    points.set(
      row.beat,
      mark(row.beat, row.bpm, row.transition, row.beforeBpm === void 0 ? {} : { beforeBpm: row.beforeBpm })
    );
  }
  return [...points.values()].sort((a, b) => a.beat - b.beat);
}
function pointIndex(points, beat2) {
  let low = 0, high = points.length - 1;
  while (low < high) {
    const middle = low + high + 1 >> 1;
    if (points[middle].beat <= beat2) low = middle;
    else high = middle - 1;
  }
  return low;
}
function tempoAt(points, beat2) {
  if (!points?.length || !Number.isFinite(beat2) || beat2 < 0) throw new Error("De positie voor het tempo is ongeldig.");
  const index = pointIndex(points, beat2), start = points[index], end = points[index + 1];
  if (end?.transition === "linear" && beat2 > start.beat && beat2 < end.beat)
    return start.bpm + ((end.beforeBpm ?? end.bpm) - start.bpm) * (beat2 - start.beat) / (end.beat - start.beat);
  return start.bpm;
}
function slopeAt(points, index) {
  const start = points[index], end = points[index + 1];
  return end?.transition === "linear" ? ((end.beforeBpm ?? end.bpm) - start.bpm) / (end.beat - start.beat) : 0;
}
function segmentSeconds(bpm, slope, beats) {
  return Math.abs(slope) < 1e-12 ? beats * 60 / bpm : 60 / slope * Math.log1p(slope * beats / bpm);
}
function tempoSeconds(points, from, to) {
  if (!points?.length || ![from, to].every((value2) => Number.isFinite(value2) && value2 >= 0))
    throw new Error("Het tempobereik is ongeldig.");
  if (to < from) return -tempoSeconds(points, to, from);
  let beat2 = from, time = 0, index = pointIndex(points, from);
  while (beat2 < to) {
    const end = Math.min(to, points[index + 1]?.beat ?? to), slope = slopeAt(points, index);
    const bpm = points[index].bpm + slope * (beat2 - points[index].beat);
    time += segmentSeconds(bpm, slope, end - beat2);
    beat2 = end;
    index++;
  }
  return time;
}
function tempoBeatAtSeconds(points, from, seconds) {
  if (!points?.length || !Number.isFinite(from) || from < 0 || !Number.isFinite(seconds) || seconds < 0)
    throw new Error("De tijdpositie is ongeldig.");
  let beat2 = from, remaining = seconds, index = pointIndex(points, from);
  while (true) {
    const next = points[index + 1], slope = slopeAt(points, index);
    const bpm = points[index].bpm + slope * (beat2 - points[index].beat);
    const available = next ? segmentSeconds(bpm, slope, next.beat - beat2) : Infinity;
    if (remaining <= available || !next)
      return beat2 + (Math.abs(slope) < 1e-12 ? remaining * bpm / 60 : bpm / slope * Math.expm1(remaining * slope / 60));
    remaining -= available;
    beat2 = next.beat;
    index++;
  }
}
var inPracticeRange = (value2) => Number.isFinite(value2) && value2 >= 15 && value2 <= 1e3;
function validatePracticeOptions(baseBpm, explicitBpm, tempoPercent, tempoEdits) {
  if (!Number.isFinite(baseBpm) || baseBpm <= 0 || explicitBpm !== void 0 && !inPracticeRange(baseBpm))
    throw new Error("Kies een oefentempo tussen 15 en 1.000 BPM.");
  if (!Number.isFinite(tempoPercent) || tempoPercent < 20 || tempoPercent > 200)
    throw new Error("Kies een oefensnelheid tussen 20 en 200 procent.");
  if (!Array.isArray(tempoEdits) || tempoEdits.length > 64) throw new Error("Kies maximaal 64 eigen tempowisselingen.");
}
function applyPracticeTempoEdits(changed, tempoEdits, measures, factor) {
  const visited = /* @__PURE__ */ new Set();
  for (const row of tempoEdits) {
    if (!row || !Number.isInteger(row.measure) || !measures[row.measure - 1] || visited.has(row.measure) || !inPracticeRange(row.bpm) || !validTransition(row.transition) || row.beforeBpm !== void 0 && (!inPracticeRange(row.beforeBpm) || row.transition !== "linear"))
      throw new Error("Kies voor elke tempowisseling een eigen bestaande maat, een overgang en 15\u20131.000 BPM.");
    visited.add(row.measure);
    const beat2 = measures[row.measure - 1].start;
    changed.set(
      beat2,
      mark(beat2, row.bpm * factor, row.transition, {
        kind: "practice",
        ...row.beforeBpm === void 0 ? {} : { beforeBpm: row.beforeBpm * factor }
      })
    );
  }
}
function practiceTempoPoints(score, { measures = score.measures, firstMeasure = 1, bpm, tempoPercent = 100, tempoEdits = [] } = {}) {
  const source = scoreTempoPoints(score), initialBeat = measures?.[firstMeasure - 1]?.start;
  if (!measures || initialBeat === void 0 || !Number.isFinite(initialBeat))
    throw new Error("Kies een bestaande beginmaat voor het tempo.");
  const initialTempo = tempoAt(source, initialBeat), baseBpm = bpm ?? initialTempo;
  validatePracticeOptions(baseBpm, bpm, tempoPercent, tempoEdits);
  const factor = tempoPercent / 100, scale = baseBpm / initialTempo * factor;
  const changed = new Map(
    source.map((row) => [
      row.beat,
      {
        ...row,
        bpm: row.bpm * scale,
        ...row.beforeBpm === void 0 ? {} : { beforeBpm: row.beforeBpm * scale },
        kind: "source"
      }
    ])
  );
  const activeIndex = pointIndex(source, initialBeat), exact = source[activeIndex].beat === initialBeat;
  const initialTransition = exact ? source[activeIndex].transition : source[activeIndex + 1]?.transition === "linear" ? "linear" : void 0;
  changed.set(
    initialBeat,
    mark(initialBeat, baseBpm * factor, initialTransition, {
      kind: "start",
      ...exact && source[activeIndex].beforeBpm !== void 0 ? { beforeBpm: source[activeIndex].beforeBpm * scale } : {}
    })
  );
  applyPracticeTempoEdits(changed, tempoEdits, measures, factor);
  return {
    speed: baseBpm * factor,
    baseBpm,
    tempoPercent,
    points: [...changed.values()].sort((a, b) => a.beat - b.beat)
  };
}
function validateTempoExpansion(points, endBeat, step) {
  if (!Array.isArray(points) || !points.length || !Number.isFinite(endBeat) || endBeat < points[0].beat || !Number.isFinite(step) || step <= 0)
    throw new Error("De tempolijn voor export is ongeldig.");
}
function expandTempoMap(points, { endBeat = points?.at(-1)?.beat ?? 0, step = 0.125 } = {}) {
  validateTempoExpansion(points, endBeat, step);
  const expanded = /* @__PURE__ */ new Map();
  for (let index = 0; index < points.length && points[index].beat <= endBeat + EPS3; index++) {
    const point = points[index], next = points[index + 1];
    expanded.set(point.beat, { beat: point.beat, bpm: point.bpm });
    if (next?.transition === "linear") {
      const end = Math.min(next.beat, endBeat), count2 = Math.ceil((end - point.beat) / step);
      if (count2 > 2e5 || expanded.size + count2 > 2e5) throw new Error("De tempolijn bevat te veel exportpunten.");
      for (let sample = 1; sample < count2; sample++) {
        const beat2 = point.beat + sample * step;
        if (beat2 < end - EPS3) expanded.set(beat2, { beat: beat2, bpm: tempoAt(points, beat2) });
      }
    }
  }
  if (endBeat > points[0].beat) expanded.set(endBeat, { beat: endBeat, bpm: tempoAt(points, endBeat) });
  return [...expanded.values()].sort((a, b) => a.beat - b.beat);
}

// src/practice-tone-effects.mjs
var clip = (value2, min, max) => Math.max(min, Math.min(max, value2));
var lerp = (from, to, t2) => from + (to - from) * t2;
var epsilon = 1e-6;
var staffOf = (part, staff) => `${part ?? ""}\0${staff ?? 1}`;
var hairpinEnd = (mark2, from) => dynamicVelocity(mark2.toDynamic) ?? clip(from + (mark2.kind === "crescendo" ? 31 : -31), 1, 127);
function applyPracticeHairpins(notes, bars, writtenTracks = []) {
  const initialBeat = bars[0]?.start ?? 0, inherited = /* @__PURE__ */ new Map();
  if (initialBeat > 0) {
    for (const { id, notes: source } of writtenTracks) {
      const markings = source.filter((note) => note.beat < initialBeat && (note.expression?.hairpin || note.expression?.dynamic)).sort((a, b) => a.beat - b.beat);
      for (const note of markings) {
        const idKey = staffOf(id, note.staff), mark2 = note.expression?.hairpin;
        const length = mark2?.beats ?? note.duration, end = note.beat + length;
        if (!mark2 || end <= initialBeat) {
          inherited.delete(idKey);
          continue;
        }
        const base = midiVelocity(performedNoteExpression(note).velocity ?? 88), to = hairpinEnd(mark2, base);
        inherited.set(idKey, { beats: end - initialBeat, from: lerp(base, to, (initialBeat - note.beat) / length), to });
      }
    }
  }
  if (!inherited.size && !notes.some((note) => note.expression?.hairpin || note.expression?.articulations?.some((mark2) => mark2 === "breath" || mark2 === "caesura"))) return notes;
  const byNote = /* @__PURE__ */ new Map();
  const nextWritten = bars.map((bar, index) => {
    const next = bars[index + 1];
    return next && next.loop === bar.loop && Math.abs(next.start - (bar.start + bar.length)) < epsilon;
  });
  const at = (bar, beat2) => bar.time + tempoSeconds(bar.changes, 0, clip(beat2, 0, bar.length));
  const endAt = (visit, beats) => {
    while (beats > bars[visit].length && nextWritten[visit]) {
      beats -= bars[visit].length;
      visit++;
    }
    return at(bars[visit], beats);
  };
  const spans = Map.groupBy(notes, (note) => staffOf(note.partId, note.staff));
  for (const [id, group3] of spans) {
    const resume = (visit2) => {
      const rule = inherited.get(id), bar = bars[visit2];
      return rule && bar.start === initialBeat ? { start: bar.time, end: endAt(visit2, rule.beats), from: rule.from, to: rule.to, inherited: true } : void 0;
    };
    let visit = 0, hairpin = resume(0);
    for (const note of group3.toSorted((a, b) => a.time - b.time)) {
      while (visit + 1 < bars.length && note.time >= bars[visit + 1].time - epsilon) {
        if (!nextWritten[visit]) hairpin = resume(visit + 1);
        visit++;
      }
      if (hairpin && note.time > hairpin.end + epsilon) hairpin = void 0;
      const start = note.time, expression2 = note.expression, mark2 = expression2?.hairpin;
      if (mark2) {
        const left = mark2.beats ?? note.writtenDuration;
        let end = start + note.duration;
        if (Number.isFinite(left) && left > 0 && bars[visit]) end = endAt(visit, left + note.beat);
        const from2 = clip(midiVelocity(note.velocity ?? 88), 1, 127);
        const to2 = hairpinEnd(mark2, from2);
        hairpin = end > start + epsilon ? { start, end, from: from2, to: to2 } : void 0;
      } else if (expression2?.dynamic && hairpin && (hairpin.inherited || start > hairpin.start + epsilon)) {
        hairpin = void 0;
      }
      let duration = note.duration;
      if (expression2?.articulations?.includes("breath")) duration -= Math.min(0.075, duration * 0.29);
      if (expression2?.articulations?.includes("caesura")) duration -= Math.min(0.16, duration * 0.46);
      if (!hairpin) {
        if (duration !== note.duration) byNote.set(note, { ...note, duration });
        continue;
      }
      const value2 = (time) => lerp(hairpin.from, hairpin.to, clip((time - hairpin.start) / (hairpin.end - hairpin.start), 0, 1));
      const from = value2(start), to = value2(start + duration), velocity = Math.max(from, to);
      const gainFrom = (from / velocity) ** 1.7, gainTo = (to / velocity) ** 1.7;
      const travel = clip(hairpin.end - start, 0, duration);
      byNote.set(note, {
        ...note,
        duration,
        velocity: velocity / 127,
        ...Math.abs(gainTo - gainFrom) > 0.012 && travel > epsilon ? { practiceGain: { from: gainFrom, to: gainTo, seconds: travel } } : {}
      });
    }
  }
  return byNote.size ? notes.map((note) => byNote.get(note) ?? note) : notes;
}

// src/practice-mix.mjs
var PRACTICE_MIX_DEFAULTS = Object.freeze({ volume: 100, pan: 0, muted: false, lowDb: 0, midDb: 0, highDb: 0 });
var PRACTICE_EQ_FREQUENCIES = Object.freeze([70, 180, 320, 600, 1e3, 3e3, 6e3, 12e3, 14e3, 16e3]);
var PRACTICE_EQ_RANGE = Object.freeze({ min: -12, max: 12 });
var limits = Object.freeze({ volume: [0, 200], pan: [-100, 100], lowDb: [-12, 12], midDb: [-12, 12], highDb: [-12, 12], preampDb: [-12, 12] });
var validDecibels = (value2) => Number.isFinite(value2) && value2 >= PRACTICE_EQ_RANGE.min && value2 <= PRACTICE_EQ_RANGE.max;
function validPracticeMix(value2) {
  return value2 !== null && typeof value2 === "object" && !Array.isArray(value2) && Object.entries(value2).every(([key2, setting]) => {
    if (key2 === "muted") return typeof setting === "boolean";
    if (key2 === "eq") return Array.isArray(setting) && setting.length === PRACTICE_EQ_FREQUENCIES.length && Array.from(setting).every(validDecibels);
    if (!Object.hasOwn(limits, key2)) return false;
    const [min, max] = limits[key2];
    return Number.isFinite(setting) && setting >= min && setting <= max;
  });
}

// src/instrument-audio.mjs
var cacheLimit = 64 * 1024 * 1024;
var msBasic = Object.freeze({ id: "ms-basic", name: "MS Basic", file: "MS Basic.sf3", bytes: 51278610 });

// src/harmony-theory.mjs
var mod12 = (n) => (n % 12 + 12) % 12;
function sameHarmony(before, after) {
  return ["known", "ambiguous"].includes(before.status) && before.status === after.status && before.root === after.root && before.bass === after.bass && before.intervals.length === after.intervals.length && before.intervals.every((interval, index) => interval === after.intervals[index]);
}
var LETTERS = "CDEFGAB";
var NATURAL = [0, 2, 4, 5, 7, 9, 11];
var unique = (values) => [...new Set(values)];
var acc = (alter) => alter < 0 ? "b".repeat(-alter) : "#".repeat(alter);
var pitchText = (value2) => String(value2 ?? "").trim().replace(/♭/g, "b").replace(/♯/g, "#").replace(/𝄫/gu, "bb").replace(/𝄪/gu, "##").replace(/♮/g, "");
function parseSpelledPitch(value2) {
  if (value2 && typeof value2 === "object" && typeof value2.letter === "string") {
    return parseSpelledPitch(value2.letter + acc(value2.pitchAlter ?? value2.alter ?? 0) + (Number.isInteger(value2.octave) ? value2.octave : ""));
  }
  const match = pitchText(value2).match(/^([A-Ga-g])([#b]*|x)(-?\d+)?$/);
  if (!match) throw new Error("Gebruik een nootnaam zoals C, F#, Bbb of C4.");
  const letter = match[1].toUpperCase(), alter = match[2] === "x" ? 2 : [...match[2]].reduce((sum, a) => sum + (a === "#" ? 1 : -1), 0);
  if (Math.abs(alter) > 8) throw new Error("Deze toonspelling bevat te veel voortekens.");
  const octave = match[3] === void 0 ? void 0 : Number(match[3]), natural2 = NATURAL[LETTERS.indexOf(letter)];
  const name = letter + acc(alter), result = { letter, alter, name, pitchClass: mod12(natural2 + alter) };
  if (octave !== void 0) {
    result.octave = octave;
    result.midi = 12 * (octave + 1) + natural2 + alter;
    result.text = name + octave;
  } else result.text = name;
  return result;
}
function transposeSpelledPitch(value2, { diatonic = 0, semitones = 0 } = {}) {
  const p = parseSpelledPitch(value2);
  if (!Number.isInteger(diatonic) || !Number.isInteger(semitones)) throw new Error("Geef een geheel interval in letters en halve tonen.");
  const octave = p.octave ?? 4, d = 7 * octave + LETTERS.indexOf(p.letter) + diatonic;
  const targetOctave = Math.floor(d / 7), rank = (d % 7 + 7) % 7;
  const sounding = (p.midi ?? 12 * (octave + 1) + NATURAL[LETTERS.indexOf(p.letter)] + p.alter) + semitones;
  const alter = sounding - (12 * (targetOctave + 1) + NATURAL[rank]);
  const result = parseSpelledPitch(LETTERS[rank] + acc(alter) + (p.octave === void 0 ? "" : targetOctave));
  return result;
}
var degreeValue = (value2) => {
  if (value2 && typeof value2 === "object") {
    const degree = Number(value2.degree), alter = Number(value2.alter ?? 0);
    if (Number.isInteger(degree) && degree >= 1 && degree <= 99 && Number.isInteger(alter) && Math.abs(alter) <= 8) return { degree, alter };
  }
  const match = pitchText(value2).match(/^([#b]*)([1-9]\d?)$/);
  if (!match) throw new Error("Gebruik een akkoordgraad zoals 3, b7 of #11.");
  return { degree: Number(match[2]), alter: [...match[1]].reduce((s, c) => s + (c === "#" ? 1 : -1), 0) };
};
function spellDegree(root, value2) {
  const { degree, alter } = degreeValue(value2), diatonic = degree - 1, semitones = 12 * Math.floor(diatonic / 7) + NATURAL[diatonic % 7] + alter;
  const p = transposeSpelledPitch(root, { diatonic, semitones });
  return { ...p, pitchAlter: p.alter, degreeAlter: alter, degree, alter, label: acc(alter) + degree, semitones };
}
var qualityRows = [
  ["", "Majeur", ["1", "3", "5"]],
  ["m", "Mineur", ["1", "b3", "5"]],
  ["5", "Powerchord", ["1", "5"]],
  ["sus2", "Sus 2", ["1", "2", "5"]],
  ["sus4", "Sus 4", ["1", "4", "5"]],
  ["dim", "Verminderd", ["1", "b3", "b5"]],
  ["aug", "Overmatig", ["1", "3", "#5"]],
  ["6", "Majeur 6", ["1", "3", "5", "6"]],
  ["m6", "Mineur 6", ["1", "b3", "5", "6"]],
  ["6/9", "Sext-none", ["1", "3", "5", "6", "9"]],
  ["7", "Dominant 7", ["1", "3", "5", "b7"]],
  ["maj7", "Majeur 7", ["1", "3", "5", "7"]],
  ["m7", "Mineur 7", ["1", "b3", "5", "b7"]],
  ["m(maj7)", "Mineur-majeur 7", ["1", "b3", "5", "7"]],
  ["m7b5", "Halfverminderd", ["1", "b3", "b5", "b7"]],
  ["dim7", "Verminderd 7", ["1", "b3", "b5", "bb7"]],
  ["add9", "Add 9", ["1", "3", "5", "9"]],
  ["madd9", "Mineur add 9", ["1", "b3", "5", "9"]],
  ["9", "Dominant 9", ["1", "3", "5", "b7", "9"]],
  ["maj9", "Majeur 9", ["1", "3", "5", "7", "9"]],
  ["m9", "Mineur 9", ["1", "b3", "5", "b7", "9"]],
  ["11", "Dominant 11", ["1", "3", "5", "b7", "9", "11"]],
  ["m11", "Mineur 11", ["1", "b3", "5", "b7", "9", "11"]],
  ["13", "Dominant 13", ["1", "3", "5", "b7", "9", "11", "13"]],
  ["maj13", "Majeur 13", ["1", "3", "5", "7", "9", "11", "13"]],
  ["m13", "Mineur 13", ["1", "b3", "5", "b7", "9", "11", "13"]],
  ["7sus4", "Dominant sus 4", ["1", "4", "5", "b7"]],
  ["7b5", "Dominant b5", ["1", "3", "b5", "b7"]],
  ["7#5", "Dominant #5", ["1", "3", "#5", "b7"]],
  ["7b9", "Dominant b9", ["1", "3", "5", "b7", "b9"]],
  ["7#9", "Dominant #9", ["1", "3", "5", "b7", "#9"]],
  ["7#11", "Dominant #11", ["1", "3", "5", "b7", "#11"]],
  ["7alt", "Altered dominant", ["1", "3", "b7"]]
];
var HARMONY_QUALITIES = Object.freeze(qualityRows.map(([id, label, formula]) => Object.freeze({ id, suffix: id, label, name: label, formula: Object.freeze(formula) })));
var unknownChord = (symbol, reason) => ({ status: "unknown", symbol, original: symbol, root: null, rootName: null, bass: null, bassName: null, degrees: [], intervals: [], pitchClasses: [], requiredPitchClasses: [], optionalPitchClasses: [], explanation: reason ?? "Deze schrijfwijze blijft bewaard. De akkoordbouw is nog niet bepaald." });
function chordResult({ symbol, root, bass = null, formula, quality = "", ambiguous = false, possibleDegrees = [] }) {
  const r = parseSpelledPitch(root), b = bass ? parseSpelledPitch(bass) : null;
  const degrees = formula.map((v) => spellDegree(r.name, v)).sort((a, b2) => a.degree - b2.degree || a.alter - b2.alter);
  const highest = Math.max(...degrees.map((d) => d.degree));
  const required = degrees.filter((d) => d.degree !== 5 || d.alter !== 0 || degrees.length === 2).filter((d) => ![9, 11].includes(d.degree) || d.degree === highest || d.alter !== 0);
  const pitchClasses = unique(degrees.map((d) => d.pitchClass)), requiredPitchClasses = unique(required.map((d) => d.pitchClass));
  return {
    status: ambiguous ? "ambiguous" : "known",
    symbol,
    original: symbol,
    quality,
    root: r.pitchClass,
    rootName: r.name,
    bass: b?.pitchClass ?? null,
    bassName: b?.name ?? null,
    degrees,
    formula: degrees.map((d) => d.label),
    intervals: degrees.map((d) => d.semitones),
    pitchClasses,
    requiredPitchClasses,
    optionalPitchClasses: pitchClasses.filter((pc) => !requiredPitchClasses.includes(pc)),
    possibleDegrees: possibleDegrees.map((d) => spellDegree(r.name, d)),
    explanation: ambiguous ? "Alt bepaalt de terts en kleine septiem; kies de gewijzigde kwinten en nonen afzonderlijk." : degrees.map((d) => `${d.label} = ${d.name}`).join(" \xB7 ")
  };
}
function parseHarmonyChord(value2) {
  const original = String(value2 ?? "").trim();
  if (/^(?:N\.?\s*C\.?|geen akkoord|R|X)$/i.test(original)) return { ...unknownChord(original, ""), status: "none", explanation: "Geen aangeduide harmonie. Dit is geen stilzwijgend C-akkoord." };
  let text4 = pitchText(original).replace(/Δ/g, "maj").replace(/[−–]/g, "m").replace(/°|º/g, "dim").replace(/ø/g, "halfDim").replace(/\s/g, "");
  const match = text4.match(/^([A-Ga-g](?:#+|b+|x)?)(.*)$/);
  if (!match) return unknownChord(original);
  let root, bass = null;
  try {
    root = parseSpelledPitch(match[1]).name;
  } catch {
    return unknownChord(original);
  }
  let suffix = match[2], bassMatch = suffix.match(/\/([A-Ga-g](?:#+|b+|x)?)$/);
  if (bassMatch) {
    try {
      bass = parseSpelledPitch(bassMatch[1]).name;
    } catch {
      return unknownChord(original);
    }
    suffix = suffix.slice(0, bassMatch.index);
  }
  if (/^\[[#b\d,;]+\]$/.test(suffix)) {
    try {
      return chordResult({ symbol: original, root, bass, formula: unique(suffix.slice(1, -1).split(/[,;]/).map((d) => {
        const v = degreeValue(d);
        return acc(v.alter) + v.degree;
      })), quality: "custom" });
    } catch {
      return unknownChord(original);
    }
  }
  suffix = suffix.replace(/[(),]/g, "");
  let kind = "major", majorSeventh = false;
  const prefix = suffix.match(/^(halfDim|minor|min|maj|dim|aug|M|m|o|\+|-)/);
  if (prefix) {
    suffix = suffix.slice(prefix[0].length);
    kind = ["minor", "min", "m", "-"].includes(prefix[0]) ? "minor" : ["dim", "o"].includes(prefix[0]) ? "dim" : ["aug", "+"].includes(prefix[0]) ? "aug" : prefix[0] === "halfDim" ? "halfDim" : "major";
    majorSeventh = ["maj", "M"].includes(prefix[0]);
  }
  if (["minor", "aug", "dim"].includes(kind) && /^(maj|Maj|M)/.test(suffix)) {
    suffix = suffix.replace(/^(maj|Maj|M)/, "");
    majorSeventh = true;
  }
  let formula = kind === "minor" ? ["1", "b3", "5"] : kind === "dim" || kind === "halfDim" ? ["1", "b3", "b5"] : kind === "aug" ? ["1", "3", "#5"] : ["1", "3", "5"];
  const extension = suffix.match(/^(6\/9|13|11|9|7|6|5)/);
  let ext = extension?.[0] ?? "";
  if (extension) suffix = suffix.slice(ext.length);
  if (kind === "halfDim" && !ext) ext = "7";
  if (ext === "5" && (kind !== "major" || majorSeventh)) return unknownChord(original);
  if (ext === "5") formula = ["1", "5"];
  else if (ext === "6" || ext === "6/9") formula.push("6", ...ext === "6/9" ? ["9"] : []);
  else if (["7", "9", "11", "13"].includes(ext)) {
    formula.push(majorSeventh ? "7" : kind === "dim" ? "bb7" : "b7");
    if (Number(ext) >= 9) formula.push("9");
    if (Number(ext) >= 11) formula.push("11");
    if (Number(ext) >= 13) formula.push("13");
  } else if (majorSeventh) return unknownChord(original, "Een majeur-septiemteken vraagt hier een uitbreiding zoals maj7 of maj9.");
  const altered = /* @__PURE__ */ new Set();
  let ambiguous = false;
  while (suffix) {
    let token;
    if (token = suffix.match(/^sus([24])/)) {
      formula = formula.filter((d) => degreeValue(d).degree !== 3);
      formula.push(token[1]);
    } else if (token = suffix.match(/^add([#b]*[1-9]\d?)/)) {
      formula.push(token[1]);
    } else if (token = suffix.match(/^(?:omit|no)([1-9]\d?)/)) {
      formula = formula.filter((d) => degreeValue(d).degree !== Number(token[1]));
    } else if (token = suffix.match(/^([#b]+)([1-9]\d?)/)) {
      const degree = Number(token[2]);
      if (!altered.has(degree)) {
        formula = formula.filter((d) => degreeValue(d).degree !== degree);
        altered.add(degree);
      }
      formula.push(token[1] + degree);
    } else if (token = suffix.match(/^alt/)) {
      ambiguous = true;
      formula = formula.filter((d) => ![5, 9, 11, 13].includes(degreeValue(d).degree));
      if (!formula.some((d) => degreeValue(d).degree === 7)) formula.push("b7");
    } else return unknownChord(original);
    suffix = suffix.slice(token[0].length);
  }
  if (!formula.length) return unknownChord(original, "Deze formule bevat geen tonen.");
  try {
    return chordResult({ symbol: original, root, bass, formula: unique(formula), quality: match[2].replace(/\/[A-Ga-g][#b]*$/, ""), ambiguous, possibleDegrees: ambiguous ? ["b5", "#5", "b9", "#9"] : [] });
  } catch {
    return unknownChord(original);
  }
}
var familyRows = [
  ["major", "Majeur", [2, 2, 1, 2, 2, 2, 1], [1, 2, 3, 4, 5, 6, 7], ["Ionisch", "Dorisch", "Frygisch", "Lydisch", "Mixolydisch", "Aeolisch", "Lokrisch"]],
  ["harmonic-minor", "Harmonisch mineur", [2, 1, 2, 2, 1, 3, 1], [1, 2, 3, 4, 5, 6, 7], ["Harmonisch mineur", "Lokrisch 6", "Ionisch #5", "Dorisch #4", "Frygisch dominant", "Lydisch #2", "Superlokrisch bb7"]],
  ["melodic-minor", "Melodisch mineur", [2, 1, 2, 2, 2, 2, 1], [1, 2, 3, 4, 5, 6, 7], ["Melodisch mineur", "Dorisch b2", "Lydisch #5", "Lydisch dominant", "Mixolydisch b6", "Lokrisch 2", "Altered"]],
  ["harmonic-major", "Harmonisch majeur", [2, 2, 1, 2, 1, 3, 1], [1, 2, 3, 4, 5, 6, 7], []],
  ["pentatonic", "Majeurpentatoniek", [2, 2, 3, 2, 3], [1, 2, 3, 5, 6], ["Majeurpentatoniek", "", "", "", "Mineurpentatoniek"]],
  ["blues", "Blues, vaste zesnotenbenadering", [3, 2, 1, 1, 3, 2], [1, 3, 4, 5, 5, 7], []],
  ["whole-tone", "Heletoons", [2, 2, 2, 2, 2, 2], [1, 2, 3, 4, 5, 7], []],
  ["octatonic", "Octatonisch half-heel", [1, 2, 1, 2, 1, 2, 1, 2], [1, 2, 3, 3, 4, 5, 6, 7], ["Half-heel", "Heel-half"]],
  ["chromatic", "Chromatisch", [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7], []]
];
var SCALE_FAMILIES = Object.freeze(familyRows.map(([id, name, steps, degreeNumbers, modeNames]) => Object.freeze({ id, name, label: name, steps: Object.freeze(steps), degreeNumbers: Object.freeze(degreeNumbers), modeNames: Object.freeze(modeNames) })));
var familyAlias = { minor: ["major", 5], ionian: ["major", 0], dorian: ["major", 1], phrygian: ["major", 2], lydian: ["major", 3], mixolydian: ["major", 4], aeolian: ["major", 5], locrian: ["major", 6], "minor-pentatonic": ["pentatonic", 4], melodicMinor: ["melodic-minor", 0], harmonicMinor: ["harmonic-minor", 0], wholeTone: ["whole-tone", 0] };
function scaleFamily(root = "C", family2 = "major", rotation = 0, { direction = "ascending", convention = "jazz" } = {}) {
  const r = parseSpelledPitch(root);
  let profile;
  if (typeof family2 === "string") {
    if (familyAlias[family2]) {
      rotation += familyAlias[family2][1];
      family2 = familyAlias[family2][0];
    }
    profile = SCALE_FAMILIES.find((f) => f.id === family2);
  } else if (family2 && Array.isArray(family2.steps)) profile = { id: "custom", name: "Eigen toonmateriaal", modeNames: [], ...family2 };
  if (!profile) throw new Error("Kies een toonladderfamilie.");
  const steps = profile.steps;
  if (!steps.length || steps.some((s) => !Number.isInteger(s) || s < 1) || steps.reduce((a, b) => a + b, 0) !== 12) throw new Error("Een stapcyclus moet positieve gehele stappen bevatten die samen 12 zijn.");
  if (!Number.isInteger(rotation)) throw new Error("Kies een gehele rotatie.");
  if (!["ascending", "descending", "up", "down"].includes(direction)) throw new Error("Kies stijgend of dalend.");
  const descending = ["descending", "down"].includes(direction), rot = (rotation % steps.length + steps.length) % steps.length;
  if (descending && convention === "classical" && profile.id === "melodic-minor" && rot === 0) {
    const natural2 = scaleFamily(root, "minor", 0, { direction: "descending", convention: "jazz" });
    return { ...natural2, id: profile.id, family: profile.id, rotation: rot, name: r.name + " klassiek melodisch mineur, dalend", convention: "classical", explanation: "De klassieke dalende leerboekvorm gebruikt hier natuurlijk mineur." };
  }
  const cycle = steps.map((_, i) => steps[(i + rot) % steps.length]), intervals2 = [0];
  for (let i = 0; i < cycle.length - 1; i++) intervals2.push(intervals2.at(-1) + cycle[i]);
  const nums = profile.degreeNumbers?.length === steps.length ? profile.degreeNumbers : steps.length === 7 ? [1, 2, 3, 4, 5, 6, 7] : null;
  const sourceIndices = intervals2.map((_, i) => (i + rot) % steps.length);
  const degrees = sourceIndices.map((source, i) => nums ? nums[source] + (i + rot >= steps.length ? 7 : 0) - nums[rot] + 1 : Math.min(7, Math.floor(intervals2[i] * 7 / 12) + 1));
  const generated = intervals2.map((semitones, i) => {
    const degree = degrees[i], base = 12 * Math.floor((degree - 1) / 7) + NATURAL[(degree - 1) % 7], alter = semitones - base;
    const p = spellDegree(r.name, { degree, alter });
    const rootMidi = r.midi ?? parseSpelledPitch(r.name + "4").midi, midi = rootMidi + semitones;
    const octave = (midi - NATURAL[LETTERS.indexOf(p.letter)] - p.pitchAlter) / 12 - 1;
    return { ...p, midi, octave, semitones };
  });
  let notes = generated;
  if (descending) notes = [generated[0], ...generated.slice(1).reverse().map((n) => ({ ...n, midi: n.midi - 12, octave: n.octave - 1, semitones: n.semitones - 12 }))];
  const mode = profile.modeNames[rot] || (rot ? profile.name + " \xB7 rotatie " + (rot + 1) : profile.name);
  return {
    id: profile.id,
    family: profile.id,
    name: r.name + " " + mode,
    label: mode,
    root: r.pitchClass,
    rootName: r.name,
    rotation: rot,
    rotationCount: steps.length,
    direction: descending ? "descending" : "ascending",
    convention,
    steps: cycle,
    intervals: notes.map((n) => n.semitones),
    formula: notes.map((n) => n.label),
    pitchClasses: notes.map((n) => n.pitchClass),
    notes,
    explanation: profile.id === "blues" ? "Een vaste 12-TET-benadering; intonatie en frase zijn hiermee niet volledig vastgelegd." : "De tonen volgen uit de stapcyclus. Het hoorbare centrum vraagt context."
  };
}

// src/pitch-spelling.mjs
var naturalPitches = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function sourceSpelling(note, octaveShift = 0) {
  const { step, alter, octave } = note.spelling ?? {};
  if (typeof step !== "string" || !Object.hasOwn(naturalPitches, step) || !Number.isInteger(alter) || alter < -2 || alter > 2 || !Number.isInteger(octave) || !Number.isInteger(octaveShift / 12)) return null;
  if ((octave + 1) * 12 + naturalPitches[step] + alter !== note.midi) return null;
  return { step, alter, octave: octave + octaveShift / 12 };
}

// src/practice-expression-events.mjs
var epsilon2 = 1e-7;
var shortestAttack = 0.012;
var maxPickup = 0.055;
var maxTremoloAttacks = 128;
var rollMarks = /* @__PURE__ */ new Set(["brush-down", "brush-up", "arpeggio-up", "arpeggio-down", "rasgueado"]);
var pickupTechniques = /* @__PURE__ */ new Set(["arco", "pizzicato", "fingerstyle", "pick-down", "pick-up", "palm-mute", "muted"]);
var letters = "CDEFGAB";
var naturalPitch = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
var defaultScale = scaleFamily("C", "major");
var partOf = (note) => note.partId;
var staffVoiceOf = (note) => `${note.staff ?? 1}:${note.voice ?? 1}`;
var attack = (note, time, duration, midi = note.midi, velocity = note.velocity) => ({
  ...note,
  time,
  duration,
  midi,
  ornamental: true,
  effectOffset: (note.effectOffset ?? 0) + time - note.time,
  effectDuration: note.effectDuration ?? note.duration,
  ...midi === note.midi ? {} : { originalMidi: note.originalMidi ?? note.midi },
  ...velocity == null ? {} : { velocity }
});
function lowerVelocity(note, factor) {
  return Math.max(1, (note.velocity == null ? 88 : note.velocity <= 1 ? note.velocity * 127 : note.velocity) * factor) / 127;
}
function pickupAttack(note, time, duration, midi, velocity) {
  const event = attack(note, time, duration, midi, velocity);
  const techniques2 = note.expression?.techniques?.filter((mark2) => pickupTechniques.has(mark2));
  delete event.practiceGain;
  event.expression = techniques2?.length ? { techniques: techniques2 } : void 0;
  return event;
}
function lastAt(rows2, field, value2) {
  let low = 0, high = rows2.length - 1;
  while (low < high) {
    const middle = low + high + 1 >> 1;
    if (rows2[middle][field] <= value2 + epsilon2) low = middle;
    else high = middle - 1;
  }
  return rows2[low];
}
function expressionClock(bars) {
  if (!bars?.length) return {
    beatAt: (time) => time * 2,
    timeAt: (beat2) => beat2 / 2,
    quarterAt: () => 0.5
  };
  let offset = 0;
  const positions = bars.map((bar) => {
    const row = { ...bar, offset };
    offset += bar.length;
    return row;
  });
  function timePosition(time) {
    const bar = lastAt(positions, "time", time);
    return { bar, beat: tempoBeatAtSeconds(bar.changes, 0, Math.max(0, time - bar.time)) };
  }
  return {
    beatAt(time) {
      const { bar, beat: beat2 } = timePosition(time);
      return bar.offset + beat2;
    },
    timeAt(beat2) {
      const bar = lastAt(positions, "offset", beat2);
      return bar.time + tempoSeconds(bar.changes, 0, Math.max(0, beat2 - bar.offset));
    },
    quarterAt(time) {
      const { bar, beat: beat2 } = timePosition(time);
      return 60 / tempoAt(bar.changes, beat2);
    }
  };
}
function noteNeighbours(note, key2, cache) {
  const { key: tonic = "C", mode = "major" } = key2 ?? {};
  const minor = typeof tonic === "string" && tonic.endsWith("m");
  const name = minor ? tonic.slice(0, -1) : tonic;
  const family2 = minor ? "minor" : mode;
  const id = `${name}:${family2}`;
  if (!cache.has(id)) {
    let scale2;
    try {
      scale2 = scaleFamily(name, family2);
    } catch {
      scale2 = defaultScale;
    }
    cache.set(id, scale2);
  }
  const scale = cache.get(id);
  const spelling = sourceSpelling(note);
  const step = (midi, direction, written) => {
    const letterIndex = written ? letters.indexOf(written.step) + direction : null;
    const nextLetter = letterIndex === null ? void 0 : letters[(letterIndex + 7) % 7];
    const degree = nextLetter && scale.notes.find((value2) => value2.letter === nextLetter);
    if (degree) {
      const octave = written.octave + Math.floor(letterIndex / 7);
      const target = (octave + 1) * 12 + naturalPitch[nextLetter] + degree.pitchAlter;
      return { midi: target, step: nextLetter, octave };
    }
    for (let distance = 1; distance <= 12; distance++) {
      const target = midi + distance * direction;
      if (scale.pitchClasses.includes(mod12(target))) return { midi: target };
    }
    return { midi };
  };
  const upper = step(note.midi, 1, spelling);
  const lower = step(note.midi, -1, spelling);
  return { upper: upper.midi, lower: lower.midi, belowLower: step(lower.midi, -1, lower.step ? lower : null).midi };
}
function tremolo(note, strokes, clock) {
  const end = note.time + note.duration;
  const firstBeat = clock.beatAt(note.time), lastBeat = clock.beatAt(end);
  const subdivision = 2 ** -strokes;
  const stride = subdivision * Math.max(1, Math.ceil((lastBeat - firstBeat) / (subdivision * maxTremoloAttacks)));
  const boundaries = [note.time];
  for (let index = 1; index < maxTremoloAttacks; index++) {
    const beat2 = firstBeat + index * stride;
    if (beat2 >= lastBeat - epsilon2) break;
    const time = clock.timeAt(beat2);
    if (time - boundaries.at(-1) >= shortestAttack && end - time >= shortestAttack) boundaries.push(time);
  }
  if (boundaries.length === 1) return [note];
  return boundaries.map((time, index) => attack(note, time, (boundaries[index + 1] ?? end) - time));
}
function decorate(note, mark2, { upper, lower }, clock) {
  const m = note.midi;
  const quarter = clock.quarterAt(note.time);
  let pitches2, lengths;
  if (mark2 === "trill" || mark2 === "shake") {
    const step = mark2 === "trill" ? Math.max(0.032, Math.min(0.095, quarter / 8)) : Math.max(0.024, Math.min(0.066, quarter / 12));
    const available = Math.min(maxTremoloAttacks - 1, Math.floor(note.duration / step));
    const count2 = available % 2 ? available : available - 1;
    if (count2 < 3) return [note];
    pitches2 = Array.from({ length: count2 }, (_, index) => index % 2 ? upper : m);
    lengths = Array(count2).fill(note.duration / count2);
  } else {
    const fast = Math.max(shortestAttack, Math.min(0.06, quarter / 8));
    if (mark2 === "mordent" || mark2 === "inverted-mordent") {
      const step = Math.min(fast, note.duration / 3);
      pitches2 = [m, mark2 === "mordent" ? lower : upper, m];
      lengths = [step, step, note.duration - 2 * step];
    } else {
      const inverted = mark2 === "inverted-turn";
      const endTurn = mark2 === "delayed-turn";
      const step = Math.min(fast, note.duration / (endTurn ? 7 : 4));
      const first = inverted ? lower : upper;
      const second = inverted ? upper : lower;
      pitches2 = endTurn ? [m, first, m, second, m] : [first, m, second, m];
      lengths = endTurn ? [note.duration - 4 * step, step, step, step, step] : [step, step, step, note.duration - 3 * step];
    }
  }
  if (pitches2.some((midi) => midi < 0 || midi > 127) || lengths.some((duration) => duration < shortestAttack)) return [note];
  let time = note.time;
  return pitches2.map((midi, index) => {
    const duration = lengths[index];
    const event = attack(note, time, duration, midi);
    time += duration;
    return event;
  });
}
function graceNotes(note, grace, predecessors, clock) {
  if (!grace || grace.midi === note.midi || grace.midi < 0 || grace.midi > 127) return { note, pickups: [] };
  const quarter = clock.quarterAt(note.time);
  if (grace.placement === "on") {
    const duration = grace.slash ? Math.min(0.065, quarter / 8, note.duration * 0.25) : note.duration / 2;
    if (duration < shortestAttack || note.duration - duration < shortestAttack) return { note, pickups: [] };
    return {
      note: attack(note, note.time + duration, note.duration - duration),
      pickups: [pickupAttack(note, note.time, duration, grace.midi, lowerVelocity(note, 0.84))]
    };
  }
  const length = Math.min(maxPickup, note.duration / 3, quarter / (grace.slash ? 8 : 4));
  const start = Math.max(-maxPickup, note.time - length, predecessors.get(grace.midi) ?? -Infinity);
  if (note.time - start < shortestAttack) return { note, pickups: [] };
  return { note, pickups: [pickupAttack(note, start, note.time - start, grace.midi, lowerVelocity(note, 0.84))] };
}
function schleifer(note, { lower, belowLower }, predecessors, clock) {
  if (belowLower < 0) return [];
  const length = Math.min(maxPickup, note.duration / 2, clock.quarterAt(note.time) / 4);
  const start = Math.max(-maxPickup, note.time - length, predecessors.get(lower) ?? -Infinity, predecessors.get(belowLower) ?? -Infinity);
  const step = (note.time - start) / 2;
  if (step < shortestAttack) return [];
  const velocity = lowerVelocity(note, 0.79);
  return [pickupAttack(note, start, step, belowLower, velocity), pickupAttack(note, start + step, step, lower, velocity)];
}
function roll(group3, mark2, clock) {
  if (!mark2 || group3.length < 2 || new Set(group3.map((note) => note.midi)).size !== group3.length) return group3;
  const brushing = mark2.startsWith("brush") || mark2 === "rasgueado";
  const rising = mark2 === "brush-down" || mark2 === "arpeggio-up" || mark2 === "rasgueado";
  const stringOrder = brushing && group3.every((note) => Number.isInteger(note.string));
  const ordered = group3.toSorted((a, b) => (rising ? 1 : -1) * (stringOrder ? b.string - a.string : a.midi - b.midi));
  const quarter = clock.quarterAt(group3[0].time);
  const shortest = Math.min(...group3.map((note) => note.duration));
  const naturalSpread = mark2 === "rasgueado" ? Math.min(0.026, quarter * 0.075) : brushing ? Math.min(0.038, quarter * 0.11) : Math.min(0.17, quarter * 0.45);
  const spread = Math.min(naturalSpread, shortest * 0.4);
  const step = spread / (group3.length - 1);
  if (step < 2e-3) return group3;
  return ordered.flatMap((note, index) => {
    const offset = index * step;
    const first = attack(note, note.time + offset, note.duration - offset);
    if (mark2 !== "rasgueado") return [first];
    const gap = Math.min(0.044, quarter * 0.105, shortest * 0.25);
    if (gap < spread || gap < shortestAttack || first.duration <= gap * 2 + shortestAttack) return [first];
    return [
      attack(first, first.time, gap, first.midi, lowerVelocity(first, 0.74)),
      attack(first, first.time + gap, gap, first.midi, lowerVelocity(first, 0.86)),
      attack(first, first.time + gap * 2, first.duration - gap * 2)
    ];
  });
}
function onsetGroups(notes) {
  const groups = [];
  for (const note of notes) {
    const last = groups.at(-1);
    if (last && note.time - last[0].time < epsilon2) last.push(note);
    else groups.push([note]);
  }
  return groups;
}
function expressionSelected(note) {
  const expression2 = note.expression;
  return expression2?.grace || expression2?.ornaments?.length || tremoloStrokes(note) || expression2?.techniques?.some((mark2) => rollMarks.has(mark2));
}
var tremoloStrokes = (note) => note.expression?.tremolo?.strokes ?? (note.expression?.techniques?.some((mark2) => mark2 === "tremolo" || mark2 === "tremolo-picking") ? 3 : 0);
function practiceExpressionEvents(notes, { bars, keyAt, isPercussion = () => false, maxEvents = 96e3 } = {}) {
  if (!notes.some((note) => isPercussion(note) ? tremoloStrokes(note) : expressionSelected(note))) return notes;
  const clock = expressionClock(bars), scales = /* @__PURE__ */ new Map(), result = [];
  let changed = false;
  for (const part of Map.groupBy(notes, partOf).values()) {
    const predecessors = /* @__PURE__ */ new Map();
    for (const group3 of onsetGroups(part.toSorted((a, b) => a.time - b.time))) {
      const groups = Map.groupBy(group3, staffVoiceOf);
      const emitted = [];
      const append = (events) => {
        if (result.length + emitted.length + events.length > maxEvents) {
          throw Error("Kies een kortere oefenpassage met minder herhaalde aanslagen en versieringen.");
        }
        emitted.push(...events);
      };
      for (const chord of groups.values()) {
        const mark2 = chord.find((note) => note.expression?.techniques?.some((mark3) => rollMarks.has(mark3)))?.expression.techniques.findLast((mark3) => rollMarks.has(mark3));
        const rolled = chord.some(isPercussion) ? chord : roll(chord, mark2, clock);
        for (const original of rolled) {
          const expression2 = original.expression;
          const strokes = tremoloStrokes(original);
          if (isPercussion(original)) {
            append(strokes ? tremolo(original, strokes, clock) : [original]);
            continue;
          }
          if (!expressionSelected(original)) {
            append([original]);
            continue;
          }
          const mark3 = expression2.ornaments?.at(-1);
          const { note, pickups } = graceNotes(original, expression2.grace, predecessors, clock);
          const neighbours = mark3 && noteNeighbours(note, keyAt?.(original), scales);
          append(mark3 === "schleifer" && !pickups.length ? schleifer(note, neighbours, predecessors, clock) : pickups);
          if (mark3 && mark3 !== "schleifer") append(decorate(note, mark3, neighbours, clock));
          else if (strokes) append(tremolo(note, strokes, clock));
          else append([note]);
        }
      }
      for (const note of emitted) {
        predecessors.set(note.midi, Math.max(predecessors.get(note.midi) ?? -Infinity, note.time + note.duration));
        result.push(note);
      }
      if (emitted.length !== group3.length || emitted.some((note, index) => note !== group3[index])) changed = true;
    }
  }
  return changed ? result.sort((a, b) => a.time - b.time) : notes;
}

// src/practice-tempo-ladder.mjs
var EPS4 = 1e-8;
var DEFAULT_TEMPO_LADDER = Object.freeze({ enabled: false, step: 5, every: 4, limit: 100 });
var integerBetween = (value2, min, max) => Number.isInteger(value2) && value2 >= min && value2 <= max;
function isTempoLadder(value2) {
  return Boolean(
    value2 && typeof value2 === "object" && !Array.isArray(value2) && typeof value2.enabled === "boolean" && integerBetween(value2.step, 1, 25) && integerBetween(value2.every, 1, 32) && integerBetween(value2.limit, 20, 200)
  );
}
function tempoLadderSettings(value2) {
  return isTempoLadder(value2) ? value2 : DEFAULT_TEMPO_LADDER;
}
function ladderPercent(initial, ladder, round) {
  if (!ladder.enabled || round <= 0 || initial >= ladder.limit) return initial;
  return Math.min(ladder.limit, initial + Math.floor(round / ladder.every) * ladder.step);
}
function createPracticeRoundClock(plan) {
  const cycle = plan.cycleDuration ?? plan.duration;
  const ladder = tempoLadderSettings(plan.tempoLadder);
  const start = plan.tempoPercent ?? 100;
  const stages = [{ round: 0, time: 0, duration: cycle, scale: 1, percent: start }];
  if (plan.cycleDuration && ladder.enabled) {
    for (let round = ladder.every; round < (plan.loops ?? Infinity); round += ladder.every) {
      const previous = stages.at(-1), percent = ladderPercent(start, ladder, round);
      if (percent === previous.percent) break;
      const scale = start / percent, time = previous.time + (round - previous.round) * previous.duration;
      stages.push({ round, time, duration: cycle * scale, scale, percent });
    }
  }
  const stageForRound = (round) => stages.findLast((stage) => stage.round <= round) ?? stages[0];
  function timeForRound(round, time = 0) {
    if (round === Infinity) return Infinity;
    const stage = stageForRound(round);
    return stage.time + (round - stage.round) * stage.duration + time * stage.scale;
  }
  function position(time) {
    if (time < 0 || !plan.cycleDuration) return { round: 0, localTime: time, scale: 1, percent: start };
    const stage = stages.findLast((stage2) => stage2.time <= time + EPS4) ?? stages[0];
    const round = stage.round + Math.floor(Math.max(0, time - stage.time + EPS4) / stage.duration);
    const localTime = Math.max(0, (time - timeForRound(round)) / stage.scale);
    return { round, localTime, scale: stage.scale, percent: stage.percent };
  }
  return { timeForRound, position, scaleForRound: (round) => stageForRound(round).scale };
}
function applyTempoLadder(plan, value2) {
  const tempoLadder = tempoLadderSettings(value2);
  if (!plan.cycleDuration || !tempoLadder.enabled || ladderPercent(plan.tempoPercent, tempoLadder, tempoLadder.every) === plan.tempoPercent)
    return plan;
  const configured = { ...plan, tempoLadder };
  return { ...configured, duration: createPracticeRoundClock(configured).timeForRound(plan.loops ?? Infinity) };
}

// src/practice.mjs
var EPS5 = 1e-7;
var MAX_BARS = 1e4;
var MAX_MATERIALIZED_REPEATS = 12;
var MATERIALIZED_EVENT_BUDGET = 24e3;
var clip2 = (value2, low, high) => Math.min(high, Math.max(low, value2));
var near = (a, b) => Math.abs(a - b) < EPS5;
var sortedPitches = (pitches2) => [...new Set(pitches2)].sort((a, b) => a - b);
function sourcePart(score, id) {
  const part = id == null ? score?.parts?.[0] : score?.parts?.find((candidate) => candidate.id === id);
  if (!part) throw new Error("Kies eerst een partij om te oefenen.");
  return part;
}
function timingForPart(score, part) {
  if (!part.independent && !part.tempo && !part.tempoMap && !part.performanceOrder) return score;
  const result = { ...score, tempo: part.tempo ?? score.tempo, tempoMap: part.tempoMap ?? score.tempoMap };
  if (part.performanceOrder) result.performanceOrder = part.performanceOrder;
  else if (part.independent) delete result.performanceOrder;
  if (part.independent) result.rhythmUnknown = part.rhythmUnknown ?? false;
  return result;
}
function measuresOf(score, part) {
  if (part.measures?.length) return part.measures;
  if (score.measures?.length) return score.measures;
  const end = (part.notes || []).reduce((value2, note) => Math.max(value2, note.beat + note.duration), 0);
  const chordsEnd = (part.chords || []).reduce((value2, chord) => Math.max(value2, chord.beat + EPS5), 0);
  const count2 = Math.max(1, Math.ceil(Math.max(end, chordsEnd) / 4));
  if (!Number.isFinite(count2) || count2 > 2e3) throw new Error("De maatgrenzen van deze partij zijn ongeldig.");
  return Array.from({ length: count2 }, (_, index) => ({ start: index * 4, length: 4, numerator: 4, denominator: 4, label: String(index + 1) }));
}
function performedPracticeMeasures(measures, performanceOrder) {
  return performedMeasureVisits(measures, performanceOrder).map((visit) => visit.index);
}
function performedMeasureVisits(measures, performanceOrder) {
  if (performanceOrder !== void 0) return validatePerformanceOrder(performanceOrder, measures.length).map((number2) => ({ index: number2 - 1 }));
  const starts = /* @__PURE__ */ new Map(), ends = /* @__PURE__ */ new Map(), open = [];
  const codas = [], toCodas = [], segnos = [], commands = [], blocks = [];
  for (let index2 = 0; index2 < measures.length; index2++) {
    const bar = measures[index2];
    validateFineOffset(bar);
    if (bar.coda) codas.push(index2);
    if (bar.toCoda) toCodas.push(index2);
    if (bar.segno) segnos.push(index2);
    if (bar.daCapo && bar.dalSegno) throw new Error("Een maat kan niet tegelijk D.C. en D.S. aanwijzen.");
    const command = navigationCommand(bar);
    if (command) {
      if (!NAVIGATION_MODES.includes(command.mode)) throw new Error("Kies voor D.C. of D.S. een einde, Fine of Coda.");
      commands.push(index2);
    }
    if (bar.repeatStart) open.push(index2);
    if (!bar.repeatEnd) continue;
    const plays = bar.repeatEnd === true ? 2 : bar.repeatEnd;
    if (!Number.isInteger(plays) || plays < 2 || plays > 16) throw new Error("Een herhaling moet 2\u201316 keer gespeeld worden.");
    const start = open.pop() ?? 0;
    const block = { start, end: index2, plays, afterJump: bar.repeatAfterJump === true };
    blocks.push(block);
    const nested = starts.get(start) ?? [];
    starts.set(start, [block, ...nested]);
    ends.set(index2, block);
  }
  const namedTarget = (indices, markerField, targetId, label) => {
    const named = indices.some((index2) => measures[index2][markerField]);
    const selected = targetId && named ? indices.filter((index2) => measures[index2][markerField] === targetId) : indices;
    if (selected.length !== 1) throw new Error(`Deze ${label}-route is niet eenduidig: gebruik \xE9\xE9n passend doelteken.`);
    return selected[0];
  };
  const hasCodaReturn = commands.length > 0;
  const result = [], active = [];
  let index = 0, steps = 0, endedPass = null, returned = false, returnMode = null, finishedNavigation = false;
  const frameFor = (block) => ({ block, pass: returned && !block.afterJump ? block.plays : 1 });
  const moveTo = (target) => {
    active.length = 0;
    for (const block of blocks.filter((block2) => block2.start < target && block2.end >= target).sort((a, b) => a.start - b.start || b.end - a.end)) active.push(frameFor(block));
    endedPass = null;
    index = target;
  };
  while (index < measures.length) {
    if (++steps > MAX_BARS * 2 || result.length >= MAX_BARS) throw new Error("De herhalingen bevatten te veel afspeelmaten.");
    for (const block2 of starts.get(index) ?? []) if (!active.some((frame) => frame.block === block2)) active.push(frameFor(block2));
    const endings = [measures[index].volta].flat().filter((value2) => value2 != null);
    const block = ends.get(index);
    if (!endings.length || endings.includes(1) || block) endedPass = null;
    const pass = endedPass ?? active.at(-1)?.pass ?? (returned ? 2 : 1);
    const played = !endings.length || endings.includes(pass);
    if (played) result.push({ index });
    if (played && returned && measures[index].fine && ["fine", "end"].includes(returnMode)) {
      if (measures[index].fineOffset !== void 0) result.at(-1).endOffset = measures[index].fineOffset;
      finishedNavigation = true;
      break;
    }
    if (played && measures[index].toCoda && returned && ["coda", "end"].includes(returnMode) && codas.length) {
      const target = namedTarget(codas, "codaId", measures[index].toCodaId, "coda");
      if (target <= index) throw new Error("Het codateken moet na de verwijzing naar coda staan.");
      finishedNavigation = true;
      returnMode = "end";
      moveTo(target);
      continue;
    }
    if (played && measures[index].toCoda && !hasCodaReturn && !returned && codas.length && active.length) {
      const secondPass = active.every((frame) => frame.pass === 2);
      const targets = measures[index].toCodaId ? codas.filter((target) => measures[target].codaId === measures[index].toCodaId) : codas;
      const codaTarget = targets.length === 1 ? targets[0] : null;
      if (targets.length !== 1 || toCodas.length !== 1) {
        if (secondPass) throw new Error("Deze coda-route is niet eenduidig: gebruik \xE9\xE9n codateken en \xE9\xE9n verwijzing naar coda.");
      } else if (codaTarget <= index) {
        if (secondPass) throw new Error("Het codateken moet na de verwijzing naar coda staan.");
      } else {
        const exits = active.findIndex((frame) => frame.block.end < codaTarget);
        if (exits >= 0 && active.slice(exits).every((frame) => frame.pass === 2)) {
          active.splice(exits);
          endedPass = null;
          index = codaTarget;
          continue;
        }
      }
    }
    if (block) {
      const frame = active.at(-1);
      if (frame?.block !== block) throw new Error("De herhalingstekens overlappen onduidelijk.");
      if (frame.pass < block.plays) {
        frame.pass++;
        endedPass = null;
        index = block.start;
        continue;
      }
      endedPass = active.pop().pass;
    }
    if (played && !returned && navigationCommand(measures[index])) {
      if (commands.length !== 1) throw new Error("Meerdere D.C./D.S.-opdrachten vragen een afzonderlijke broncontrole.");
      const bar = measures[index], command = navigationCommand(bar);
      const target = command.kind === "daCapo" ? 0 : namedTarget(segnos, "segnoId", bar.dalSegnoId, "segno");
      if (target > index) throw new Error("Het segnoteken moet v\xF3\xF3r de D.S.-opdracht staan.");
      if (command.mode === "fine" && !measures.some((measure2) => measure2.fine)) throw new Error("D.C./D.S. al Fine heeft nog geen Fine-teken.");
      if (command.mode === "coda" && (!toCodas.length || !codas.length)) throw new Error("D.C./D.S. al Coda heeft een verwijzing en een codadoel nodig.");
      returned = true;
      returnMode = command.mode;
      moveTo(target);
      continue;
    }
    index++;
  }
  if (returned && ["fine", "coda"].includes(returnMode) && !finishedNavigation) throw new Error("De aangegeven Fine/Coda kon na de terugsprong niet worden bereikt. Controleer de bronroute.");
  return result;
}
function beatsInSeconds(bar, points, continuedTempo) {
  let first = 0, last = points.length - 1;
  while (first < last) {
    const middle = first + last + 1 >> 1;
    if (points[middle].beat <= bar.start + EPS5) first = middle;
    else last = middle - 1;
  }
  const initial = points[first], end = bar.start + bar.length;
  const initialBpm = near(initial.beat, bar.start) ? initial.bpm : continuedTempo ?? tempoAt(points, bar.start);
  const changes = [{ beat: 0, bpm: initialBpm, time: 0 }];
  let rampStart = bar.start, rampBpm = initialBpm;
  for (let index = first + 1; points[index]; index++) {
    const point = points[index];
    if (point.beat < end - EPS5) {
      changes.push({ beat: point.beat - bar.start, bpm: point.bpm, ...point.transition === void 0 ? {} : { transition: point.transition }, ...point.beforeBpm === void 0 ? {} : { beforeBpm: point.beforeBpm } });
      rampStart = point.beat;
      rampBpm = point.bpm;
    } else {
      if (point.transition === "linear") changes.push({ beat: bar.length, bpm: rampBpm + ((point.beforeBpm ?? point.bpm) - rampBpm) * (end - rampStart) / (point.beat - rampStart), transition: "linear" });
      break;
    }
  }
  for (let index = 1; index < changes.length; index++) changes[index].time = tempoSeconds(changes, 0, changes[index].beat);
  const seconds = (beat2) => tempoSeconds(changes, 0, beat2);
  return { changes, seconds, endTempo: tempoAt(changes, bar.length) };
}
function indexNotes(measures, notes, limit = 9e4) {
  if (notes.length > limit) throw new Error("Deze partij bevat te veel noten voor de tijdlijn.");
  if (notes.some((note) => !note || !Number.isFinite(note.beat) || note.beat < 0 || !Number.isFinite(note.duration) || note.duration <= 0 || !Number.isInteger(note.midi) || note.midi < 0 || note.midi > 127)) throw new Error("De partij bevat een ongeldige toonhoogte, duur of nootpositie.");
  const sorted = notes.map((note, index) => ({ note, index })).filter(({ note }) => !note.playbackMuted).sort((a, b) => a.note.beat - b.note.beat);
  let cursor = 0, active = [], indexed = 0;
  return measures.map(({ start, length }) => {
    active = active.filter(({ note }) => note.beat + note.duration > start + EPS5);
    while (sorted[cursor] && sorted[cursor].note.beat < start + length - EPS5) {
      const item = sorted[cursor++];
      if (item.note.beat + item.note.duration > start + EPS5) active.push(item);
    }
    indexed += active.length;
    if (indexed > limit * 4) throw new Error("Kies een partij met minder gelijktijdig aangehouden noten.");
    return [...active];
  });
}
function indexPracticeChords(measures, chords) {
  const ordered = (chords ?? []).filter((chord) => Number.isFinite(chord?.beat) && chord.beat >= 0 && typeof chord.symbol === "string" && chord.symbol.trim()).sort((a, b) => a.beat - b.beat);
  let index = 0, previous = "";
  return measures.map((bar) => {
    while (index < ordered.length && ordered[index].beat < bar.start - EPS5) previous = ordered[index++].symbol;
    const before = previous, first = index;
    while (index < ordered.length && ordered[index].beat < bar.start + bar.length - EPS5) previous = ordered[index++].symbol;
    return { before, chords: ordered.slice(first, index) };
  });
}
function performedBarClocks(measures, points, visits) {
  let previousIndex, previousTempo;
  const lastVisits = new Map(visits.map(({ index }, visit) => [index, visit]));
  return visits.map(({ index, endOffset }, visit) => {
    const written = measures[index];
    const bar = endOffset === void 0 ? written : { ...written, length: endOffset };
    const movesForward = previousIndex !== void 0 && index > previousIndex;
    const clock = beatsInSeconds(bar, points, movesForward ? previousTempo : void 0);
    previousIndex = index;
    previousTempo = clock.endTempo;
    return { index, bar, clock, finalVisit: lastVisits.get(index) === visit };
  });
}
function ensemblePerformanceVisits(score, part, measures, activeOrder) {
  let leader = part.id;
  let order = performedMeasureVisits(measures, activeOrder);
  for (const candidate of score.parts) {
    if (candidate === part) continue;
    const grid = measuresOf(score, candidate);
    if (grid.length !== measures.length || !grid.every((bar, index) => near(bar.start, measures[index].start) && near(bar.length, measures[index].length))) continue;
    const route = performedMeasureVisits(grid, timingForPart(score, candidate).performanceOrder);
    const preciseStop = route.at(-1)?.endOffset !== void 0;
    const currentPreciseStop = order.at(-1)?.endOffset !== void 0;
    if (preciseStop !== currentPreciseStop ? preciseStop : route.length > order.length || route.length === order.length && candidate.id < leader) {
      order = route;
      leader = candidate.id;
    }
  }
  return order;
}
function appendSoundingBar(bar, source, { origin, coordinate, previous, priorWrittenEnd, output, measure: measure2, loop, finalVisit = false, playbackDetails }) {
  const attacks = /* @__PURE__ */ new Map(), tails = /* @__PURE__ */ new Map(), playedHere = /* @__PURE__ */ new Map();
  for (const { note, index: noteIndex } of source) {
    if (note.omitOnFinalPass && finalVisit) continue;
    const from = Math.max(note.beat, bar.start), to = Math.min(note.beat + note.duration, bar.start + bar.length);
    if (to <= from + EPS5) continue;
    const beat2 = from - bar.start, onset = origin + coordinate(beat2), length = coordinate(to - bar.start) - coordinate(beat2);
    const key2 = JSON.stringify([note.midi, note.string ?? null, note.staff ?? 1, String(note.voice ?? 1)]);
    const earlier = playedHere.get(key2), preceding = earlier ?? previous.get(key2);
    const continued = note.beat < from - EPS5, reachesEnd = near(to, bar.start + bar.length);
    const detached = (source2) => [source2?.articulation, ...Array.isArray(source2?.articulations) ? source2.articulations : []].some((mark2) => ["staccato", "staccatissimo", "detached-legato"].includes(typeof mark2 === "string" ? mark2 : mark2?.type));
    const jumpTie = preceding?.repeatTieTo === measure2 && preceding.sourceMeasure >= measure2 && near(note.beat, bar.start) && !detached(note) && !preceding.detached;
    const ties = preceding && near(preceding.played.time + preceding.played.duration, onset) && (continued && preceding.noteIndex === noteIndex && near(priorWrittenEnd, bar.start) || note.tieEnd && preceding.tieStart && (earlier || near(priorWrittenEnd, bar.start) || Boolean((bar.volta?.length || Number.isInteger(bar.volta)) && bar.start > priorWrittenEnd)) || jumpTie);
    const played = ties ? preceding.played : { time: onset, duration: 0, measure: measure2, beat: beat2, loop, midi: note.midi, ...note.velocity == null ? {} : { velocity: note.velocity }, ...note.expression ? { expression: note.expression } : {} };
    played.duration += length;
    if (!ties) {
      if (playbackDetails) playbackDetails.set(played, {
        string: note.string,
        staff: note.staff,
        voice: note.voice,
        spelling: note.spelling,
        writtenDuration: note.duration
      });
      output.push(played);
      if (!continued) {
        if (!attacks.has(beat2)) attacks.set(beat2, []);
        attacks.get(beat2).push(note.midi);
      }
    }
    const active = { noteIndex, tieStart: note.tieStart && near(to, note.beat + note.duration), repeatTieTo: near(to, note.beat + note.duration) ? note.repeatTieTo : void 0, sourceMeasure: measure2, detached: detached(note), played };
    playedHere.set(key2, active);
    if (reachesEnd) tails.set(key2, active);
  }
  return { attacks, tails };
}
var releaseArticulations = /* @__PURE__ */ new Set(["staccato", "staccatissimo", "spiccato", "portato", "breath", "caesura"]);
var releaseTechniques = /* @__PURE__ */ new Set(["palm-mute", "muted", "dead-note", "dead-slap"]);
function sustainLetRing(notes, bars, isPercussion) {
  if (!notes.some((note) => note.expression?.articulations?.includes("let-ring"))) return notes;
  const nextStrike = /* @__PURE__ */ new Map(), sustained = /* @__PURE__ */ new Map();
  let barIndex = bars.length - 1, sectionEnd = bars[barIndex].time + bars[barIndex].duration;
  for (let index = notes.length - 1; index >= 0; index--) {
    const note = notes[index];
    while (barIndex > 0 && note.time < bars[barIndex].time - EPS5) {
      const following = bars[barIndex--], prior = bars[barIndex];
      if (following.loop !== prior.loop || !near(following.start, prior.start + prior.length)) sectionEnd = following.time;
    }
    if (!Number.isInteger(note.string) || note.string < 1 || isPercussion(note)) continue;
    const id = JSON.stringify([note.partId, note.staff ?? 1, note.string]);
    const next = nextStrike.get(id) ?? Infinity;
    nextStrike.set(id, note.time);
    const { articulations = [], techniques: techniques2 = [] } = note.expression ?? {};
    if (!articulations.includes("let-ring") || articulations.some((mark2) => releaseArticulations.has(mark2)) || techniques2.some((mark2) => releaseTechniques.has(mark2))) continue;
    const writtenEnd = note.time + note.duration;
    const end = next < sectionEnd - EPS5 ? next : Math.min(sectionEnd, writtenEnd + 1.5);
    if (end > writtenEnd + EPS5) sustained.set(index, {
      ...note,
      duration: end - note.time,
      letRing: true,
      effectDuration: note.effectDuration ?? note.duration
    });
  }
  return sustained.size ? notes.map((note, index) => sustained.get(index) ?? note) : notes;
}
function performedScoreTiming(score, partId) {
  const part = sourcePart(score, partId), measures = measuresOf(score, part);
  score = timingForPart(score, part);
  const sourceNotes = indexNotes(measures, part.notes || [], 5e4);
  const notes = [], bars = [];
  let beat2 = 0, priorWrittenEnd = null, previous = /* @__PURE__ */ new Map();
  const visits = performedMeasureVisits(measures, score.performanceOrder);
  for (const { index, bar, clock, finalVisit } of performedBarClocks(measures, scoreTempoPoints(score), visits)) {
    const run = appendSoundingBar(bar, sourceNotes[index], { origin: beat2, coordinate: (value2) => value2, output: notes, previous, priorWrittenEnd, measure: index + 1, loop: 1, finalVisit });
    bars.push({ ...bar, measure: index + 1, beat: beat2, changes: clock.changes.map(({ beat: beat3, bpm, transition, beforeBpm }) => ({ beat: beat3, bpm, ...transition === void 0 ? {} : { transition }, ...beforeBpm === void 0 ? {} : { beforeBpm } })) });
    beat2 += bar.length;
    priorWrittenEnd = bar.start + bar.length;
    previous = run.tails;
    if (notes.length > 1e5) throw new Error("De herhalingen leveren meer dan 100.000 klinkende exportnoten op.");
  }
  return { notes: notes.map(({ time, beat: beatInMeasure, ...note }) => performedNoteExpression({ ...note, beat: time, beatInMeasure })), bars, beatLength: beat2 };
}
var CLICK_OFFSET_MS = Object.freeze({ min: -30, max: 50, default: 0 });
function planPractice(source, { partId, harmonyPart, firstMeasure = 1, lastMeasure, bpm, tempoPercent = 100, countInBars = 0, metronomeNumerator, metronomeDenominator, clickOffsetMs = CLICK_OFFSET_MS.default, loops = 1, streamRepeats = false, mode, scope = "part", manualHits, tempoEdits = [], beatRange, tempoLadder } = {}) {
  const part = sourcePart(source, partId), measures = measuresOf(source, part);
  const score = timingForPart(source, part);
  const instrument = instrumentDefinition(part);
  lastMeasure ??= Math.min(firstMeasure + 3, measures.length);
  const unknown = Boolean(part.rhythmUnknown || score.rhythmUnknown);
  mode ??= unknown ? "metronome" : "score";
  if (!["part", "all"].includes(scope)) throw new Error("Kies \xE9\xE9n partij of alle partijen samen.");
  const allParts = scope === "all" && source.parts.length > 1;
  if (allParts && mode === "manual") throw new Error("Eigen ritme geldt voor \xE9\xE9n partij. Kies bij \u2018Oefen met\u2019 de optie \u2018Partij\u2019 om samen te spelen.");
  const ensemble = allParts && mode === "score";
  if (!["score", "metronome", "manual"].includes(mode)) throw new Error("Kies partij, vrije metronoom of eigen timing.");
  if (unknown && mode === "score") throw new Error("De bron geeft geen betrouwbaar ritme. Vul de timing aan of gebruik de vrije metronoom.");
  if (mode === "score" && instrument.percussion && part.notes?.some((note) => note?.percussionKeyUnknown)) throw Error("Kies eerst de GM-slagwerktoewijzing voor de ongekende brontekens.");
  if (![firstMeasure, lastMeasure].every(Number.isInteger) || firstMeasure < 1 || lastMeasure < firstMeasure || lastMeasure > measures.length) throw new Error("Kies een bestaand maatbereik.");
  if (loops !== null && (!Number.isSafeInteger(loops) || loops < 1)) throw new Error("Vul een positief geheel aantal herhalingen in, of laat het veld leeg.");
  if (measures.length > 2e3 || measures.some((bar, index) => !Number.isFinite(bar.start) || bar.start < 0 || !Number.isFinite(bar.length) || bar.length <= 0 || !Number.isInteger(bar.numerator) || bar.numerator < 1 || bar.numerator > 64 || ![1, 2, 4, 8, 16, 32, 64, 128].includes(bar.denominator) || index > 0 && !near(bar.start, measures[index - 1].start + measures[index - 1].length))) throw new Error("De maatgrenzen of maatsoort zijn ongeldig.");
  const scoreEnd = measures.at(-1).start + measures.at(-1).length;
  const findMeasure = (beat2) => measures.findIndex((bar) => beat2 >= bar.start - EPS5 && beat2 < bar.start + bar.length - EPS5) + 1;
  const rangeStart = beatRange?.start, rangeEnd = beatRange?.tail ? scoreEnd : beatRange?.end;
  if (beatRange) {
    if (mode === "manual" || !Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeStart < measures[0].start - EPS5 || rangeEnd > scoreEnd + EPS5 || rangeEnd - rangeStart <= EPS5) throw new Error("Kies een geldig bereik van noten of akkoorden.");
    firstMeasure = findMeasure(rangeStart);
    lastMeasure = findMeasure(rangeEnd - 2 * EPS5) || firstMeasure;
  }
  if (!Number.isInteger(countInBars) || countInBars < 0 || countInBars > 4) throw new Error("Kies nul tot vier maten vooraf tellen.");
  if (!Number.isInteger(clickOffsetMs) || clickOffsetMs < CLICK_OFFSET_MS.min || clickOffsetMs > CLICK_OFFSET_MS.max) throw new Error("Kies een tikverschuiving tussen \u221230 en +50 ms.");
  if (metronomeNumerator !== void 0 && (!Number.isInteger(metronomeNumerator) || metronomeNumerator < 1 || metronomeNumerator > 32) || metronomeDenominator !== void 0 && ![1, 2, 4, 8, 16, 32, 64].includes(metronomeDenominator)) throw new Error("Kies een geldige maatsoort voor de metronoom.");
  const { speed, baseBpm, points } = practiceTempoPoints(score, { measures, firstMeasure, bpm, tempoPercent, tempoEdits });
  const sourceOffset = beatRange?.tail ? 0 : firstMeasure - 1;
  const passage = measures.slice(sourceOffset, lastMeasure);
  const begins = passage[0].start, ends = passage.at(-1).start + passage.at(-1).length;
  const notesInPassage = (track) => (track.notes || []).filter((note) => !note || !Number.isFinite(note.beat) || !Number.isFinite(note.duration) || note.beat < ends - EPS5 && note.beat + note.duration > begins + EPS5);
  const bars = [], clicks = [], notes = [], cues = [], harmony = [], playbackDetails = /* @__PURE__ */ new WeakMap();
  const writtenHarmony = indexPracticeChords(measures, (harmonyPart ?? part).chords);
  const addHarmony = (time2, symbol) => {
    if (harmony.at(-1)?.time === time2) harmony.at(-1).symbol = symbol;
    else harmony.push({ time: time2, symbol });
  };
  const sourceTracks = mode === "score" || mode === "manual" && unknown ? (ensemble ? source.parts : [part]).map((track) => {
    const written = notesInPassage(track);
    if (track !== part && written.length) {
      if (track.rhythmUnknown || !track.independent && source.rhythmUnknown) throw new Error(`Het ritme van ${track.name || track.id} ontbreekt. Vul het ritme aan om alle partijen samen te spelen.`);
      if (instrumentDefinition(track).percussion && written.some((note) => note?.percussionKeyUnknown)) throw new Error(`Kies eerst de GM-slagwerktoewijzing voor ${track.name || track.id}.`);
    }
    return { part: track, written: indexNotes(passage, written), previous: /* @__PURE__ */ new Map(), notes: ensemble ? [] : notes };
  }) : [];
  const activeTrack = sourceTracks.find((track) => track.part === part);
  const visits = ensemble ? ensemblePerformanceVisits(source, part, measures, score.performanceOrder) : performedMeasureVisits(measures, score.performanceOrder);
  const sequence = performedBarClocks(measures, points, visits);
  let compact = loops === null || loops > MAX_MATERIALIZED_REPEATS || (streamRepeats || tempoLadderSettings(tempoLadder).enabled) && loops > 1;
  let time = 0;
  for (let loop = 1; loop <= (compact ? 1 : loops); loop++) {
    for (const track of sourceTracks) track.previous.clear();
    let priorWrittenEnd = null;
    let reachedStart = false;
    for (const { index, bar: written, clock, finalVisit } of sequence) {
      const measure2 = index + 1;
      const entered = beatRange?.tail && reachedStart;
      const start = beatRange && !entered ? Math.max(written.start, rangeStart) : written.start;
      const end = beatRange && !beatRange.tail ? Math.min(written.start + written.length, rangeEnd) : written.start + written.length;
      const beforeTail = beatRange?.tail && !reachedStart && measure2 !== firstMeasure;
      if (beforeTail || !entered && (measure2 < firstMeasure || measure2 > lastMeasure || end - start <= EPS5)) {
        for (const track of sourceTracks) track.previous.clear();
        priorWrittenEnd = null;
        continue;
      }
      reachedStart = true;
      const startOffset = start - written.start;
      const trimmed = startOffset > EPS5 || end < written.start + written.length - EPS5;
      const bar = trimmed ? { ...written, start, length: end - start } : written;
      const { changes, seconds } = trimmed ? beatsInSeconds({ start: startOffset, length: bar.length }, clock.changes) : clock;
      const duration = seconds(bar.length), pulseLength = 4 / (metronomeDenominator ?? bar.denominator), pulseCount = metronomeNumerator ?? bar.numerator;
      bars.push({ measure: measure2, start: bar.start, length: bar.length, label: bar.label ?? String(measure2), time, duration, loop, changes, pulseLength, pulseCount, ...startOffset > EPS5 ? { startOffset } : {} });
      const harmonyAtMeasure = writtenHarmony[index];
      const before = harmonyAtMeasure.chords.findLast((chord) => chord.beat < bar.start - EPS5)?.symbol ?? harmonyAtMeasure.before;
      const chords = startOffset > EPS5 ? harmonyAtMeasure.chords.filter((chord) => chord.beat >= bar.start - EPS5) : harmonyAtMeasure.chords;
      const startsWithChord = chords.length > 0 && chords[0].beat <= bar.start + EPS5;
      if (!startsWithChord && (priorWrittenEnd === null || !near(priorWrittenEnd, bar.start)) && (harmony.at(-1)?.symbol ?? "") !== before) addHarmony(time, before);
      for (const chord of chords) {
        if (chord.beat >= bar.start + bar.length - EPS5) break;
        addHarmony(time + seconds(Math.max(0, chord.beat - bar.start)), chord.symbol);
      }
      for (let step = Math.max(0, Math.ceil((startOffset - EPS5) / pulseLength)), beat2 = step * pulseLength - startOffset; beat2 < bar.length - EPS5; beat2 = ++step * pulseLength - startOffset) {
        clicks.push({ time: time + seconds(Math.max(0, beat2)), measure: measure2, beat: step * pulseLength, loop, pulse: step % pulseCount + 1, accent: step % pulseCount === 0 });
      }
      let attacks = /* @__PURE__ */ new Map();
      if (mode === "manual") {
        const hits = Array.isArray(manualHits) ? manualHits : manualHits?.[measure2];
        if (!Array.isArray(hits) || !hits.length || hits.length > 32 || hits.some((beat2, i) => !Number.isFinite(beat2) || beat2 < 0 || beat2 >= measures[index].length - EPS5 || i > 0 && beatsTooClose(beat2, hits[i - 1]))) {
          throw new Error(`Vul voor maat ${measure2} oplopende aanslagen binnen de maat in.`);
        }
        const pitchGroups = Map.groupBy((activeTrack?.written[measure2 - firstMeasure] ?? []).filter(({ note }) => note.beat >= bar.start - EPS5), ({ note }) => note.beat);
        if (pitchGroups.size && pitchGroups.size !== hits.length) throw new Error(`Maat ${measure2} heeft ${pitchGroups.size} TAB-aanslagen. Vul evenveel tellen in.`);
        const writtenGroups = [...pitchGroups.values()];
        for (const [place, beat2] of hits.entries()) {
          if (beat2 >= bar.length - EPS5) break;
          const pitches2 = (writtenGroups[place] || []).map(({ note }) => note.midi);
          attacks.set(beat2, pitches2);
          for (const midi of pitches2) notes.push({ time: time + seconds(beat2), duration: seconds(Math.min(hits[place + 1] ?? bar.length, bar.length)) - seconds(beat2), measure: measure2, beat: beat2, loop, midi });
        }
      } else if (mode === "score") {
        for (const track of sourceTracks) {
          const run = appendSoundingBar(bar, track.written[index - sourceOffset], {
            origin: time,
            coordinate: seconds,
            output: track.notes,
            previous: track.previous,
            priorWrittenEnd,
            measure: measure2,
            loop,
            finalVisit,
            playbackDetails
          });
          track.previous = run.tails;
          if (track === activeTrack) attacks = run.attacks;
        }
      }
      for (const [beat2, pitches2] of attacks) {
        const midi = sortedPitches(pitches2);
        cues.push({ time: time + seconds(beat2), measure: measure2, beat: beat2, loop, midi, kind: midi.length > 1 ? "chord" : midi.length ? "note" : "rhythm" });
      }
      priorWrittenEnd = bar.start + bar.length;
      time += duration;
    }
    if (loop === 1 && !compact && loops > 1) {
      const noteCount = ensemble ? sourceTracks.reduce((sum, track) => sum + track.notes.length, 0) : notes.length;
      compact = (bars.length + clicks.length + noteCount + cues.length + harmony.length) * loops > MATERIALIZED_EVENT_BUDGET;
    }
  }
  if (!bars.length) throw new Error("De gekozen maten worden binnen deze herhalingen overgeslagen.");
  const soundingNotes = ensemble ? sourceTracks.flatMap((track) => track.notes.map((note) => {
    const routed = { ...note, partId: track.part.id };
    playbackDetails.set(routed, playbackDetails.get(note));
    return routed;
  })).sort((a, b) => a.time - b.time) : notes;
  if (mode === "score" && !soundingNotes.length) throw new Error("De passage bevat geen klinkende noten. Kies eigen aanslagen of vrije metronoom.");
  const firstPlayed = measures[bars[0].measure - 1];
  const countInNumerator = metronomeNumerator ?? firstPlayed.numerator;
  const countInDenominator = metronomeDenominator ?? firstPlayed.denominator;
  const countInPulseLength = 4 / countInDenominator, countInTempo = bars[0].changes[0].bpm;
  const countInDuration = countInBars * countInNumerator * countInPulseLength * 60 / countInTempo;
  const countInClicks = Array.from({ length: countInBars * countInNumerator }, (_, step) => ({ time: -countInDuration + step * countInPulseLength * 60 / countInTempo, measure: 0, beat: step * countInPulseLength, loop: 0, pulse: step % countInNumerator + 1, accent: step % countInNumerator === 0, countIn: true }));
  const tracks = ensemble ? sourceTracks.map(({ part: track }) => ({ id: track.id, instrumentPreset: playbackPreset(track.practiceInstrumentPreset ?? instrumentPlaybackPreset(track)).id })) : void 0;
  const performed = soundingNotes.map(performedNoteExpression);
  let playbackNotes;
  const firstBeat = bars[0].start;
  const inheritedHairpin = firstBeat > 0 && sourceTracks.some(({ part: track }) => track.notes?.some((note) => note.expression?.hairpin && note.beat < firstBeat && note.beat + (note.expression.hairpin.beats ?? note.duration) > firstBeat));
  if (inheritedHairpin || performed.some((note) => note.expression)) {
    const performance2 = performed.map((note, index) => ({ ...note, ...playbackDetails.get(soundingNotes[index]) }));
    const identities = new Map(sourceTracks.map(({ part: track }) => [ensemble ? track.id : void 0, track]));
    const keys2 = new Map([...identities].map(([id, track]) => {
      let key2 = track.key ?? score.key, mode2 = track.mode ?? score.mode;
      return [id, measuresOf(score, track).map((bar) => {
        key2 = bar.key ?? key2;
        mode2 = bar.mode ?? mode2;
        return { key: key2, mode: mode2 };
      })];
    }));
    const unpitched = new Set([...identities].filter(([, track]) => instrumentDefinition(track).percussion).map(([id]) => id));
    const isPercussion = (note) => unpitched.has(note.partId);
    const writtenTracks = [...identities].map(([id, track]) => ({ id, notes: track.notes ?? [] }));
    playbackNotes = practiceExpressionEvents(applyPracticeHairpins(performance2, bars, writtenTracks), {
      bars,
      keyAt: (note) => keys2.get(note.partId)?.[note.measure - 1],
      isPercussion
    });
    playbackNotes = sustainLetRing(playbackNotes, bars, isPercussion);
  }
  const plan = {
    partId: part.id,
    firstMeasure,
    lastMeasure,
    bpm: speed,
    baseBpm,
    tempoPercent,
    loops,
    mode,
    duration: loops === null ? Infinity : compact ? time * loops : time,
    ...compact ? { cycleDuration: time } : {},
    bars,
    clicks,
    notes: performed,
    harmony,
    ...playbackNotes ? { playbackNotes } : {},
    cues,
    countInBars,
    countInDuration,
    countInClicks,
    countInNumerator,
    countInDenominator,
    clickOffsetMs,
    ...ensemble ? { scope, tracks } : {},
    percussion: instrument.percussion,
    channel: instrument.channel,
    instrumentProgram: instrument.program,
    instrumentPreset: tracks?.find((track) => track.id === part.id)?.instrumentPreset ?? instrumentPlaybackPreset(part)
  };
  return applyTempoLadder(plan, tempoLadder);
}
var beatsTooClose = (beat2, previous) => beat2 - previous < EPS5;
function firstPracticeEventAfter(events, time) {
  let first = 0, last = events.length;
  while (first < last) {
    const middle = first + last >> 1;
    if (events[middle].time <= time) first = middle + 1;
    else last = middle;
  }
  return first;
}
function practiceRoundPosition(plan, time, clock) {
  if (plan.tempoLadder) return (clock ?? createPracticeRoundClock(plan)).position(time);
  const round = plan.cycleDuration && time >= 0 ? Math.floor(time / plan.cycleDuration) : 0;
  return { round, localTime: time - round * (plan.cycleDuration ?? 0), scale: 1, percent: plan.tempoPercent };
}
function practicePosition(plan, time, clock) {
  if (!Number.isFinite(time)) return null;
  if (time < 0 && time >= -(plan.countInDuration ?? 0)) {
    const elapsed2 = time + plan.countInDuration, pulseLength = 4 / plan.countInDenominator;
    const beat3 = elapsed2 * plan.bars[0].changes[0].bpm / 60;
    const pulseCount = plan.countInNumerator, pulseIndex2 = beat3 / pulseLength;
    const totalPulses = pulseCount * plan.countInBars, completed = Math.floor(pulseIndex2 + EPS5);
    return { time, duration: plan.duration, visitIndex: -1, measure: 0, beat: beat3, length: pulseLength * totalPulses, loop: 0, pulse: completed % pulseCount + 1, pulseCount, pulseLength, pulsePhase: pulseIndex2 % 1, countIn: true, remaining: -time, remainingPulses: Math.max(1, totalPulses - completed) };
  }
  if (time < 0 || time >= plan.duration || !plan.bars.length) return null;
  const { round, localTime, scale, percent } = practiceRoundPosition(plan, time, clock);
  const visitIndex = Math.max(0, firstPracticeEventAfter(plan.bars, localTime) - 1);
  const bar = plan.bars[visitIndex], elapsed = localTime - bar.time;
  const beat2 = clip2(tempoBeatAtSeconds(bar.changes, 0, elapsed), 0, bar.length);
  const writtenBeat = beat2 + (bar.startOffset ?? 0), pulseIndex = writtenBeat / bar.pulseLength;
  return {
    time,
    duration: plan.duration,
    visitIndex,
    measure: bar.measure,
    beat: writtenBeat,
    length: bar.length,
    loop: bar.loop + round,
    pulse: Math.floor(pulseIndex + EPS5) % (bar.pulseCount ?? Infinity) + 1,
    pulseCount: bar.pulseCount,
    pulseLength: bar.pulseLength,
    pulsePhase: pulseIndex % 1,
    ...plan.tempoLadder ? { tempoPercent: percent, bpm: tempoAt(bar.changes, beat2) / scale } : {}
  };
}

// src/grip-fingering.mjs
function minimumGripFingers(positions = []) {
  if (!Array.isArray(positions)) return Infinity;
  const strings = /* @__PURE__ */ new Map();
  for (const position of positions) {
    if (!position || typeof position !== "object") return Infinity;
    const string = position.string ?? position.str, fret = position.fret;
    if (!Number.isInteger(string) || string < 1 || string > 6 || !Number.isInteger(fret) || fret < 0 || fret > 24 || strings.has(string) && strings.get(string) !== fret) return Infinity;
    strings.set(string, fret);
  }
  let count2 = 0;
  for (const fret of new Set([...strings.values()].filter((value2) => value2 > 0))) {
    const at = [...strings].filter(([, value2]) => value2 === fret).map(([string]) => string).sort((a, b) => a - b);
    count2++;
    for (let index = 1; index < at.length; index++) for (let string = at[index - 1] + 1; string < at[index]; string++) if (!strings.has(string) || strings.get(string) < fret) {
      count2++;
      break;
    }
  }
  return count2;
}

// src/harmony-voicings.mjs
function harmonyNeckRegion(neck2, { capo = 0, maxFret = 24 } = {}) {
  const capos = Array.isArray(capo) ? capo : [capo];
  if (!Number.isInteger(maxFret) || maxFret < 0 || maxFret > 24 || !capos.length || capos.some((n) => !Number.isInteger(n) || n < 0 || n > maxFret)) throw Error("De fysieke halsgrens en capo bepalen geen geldig fretgebied.");
  if (neck2 === "auto" || neck2 === null || neck2 === void 0) return null;
  const center = Number(neck2);
  if (!Number.isInteger(center) || center < Math.min(...capos) || center > maxFret) throw Error("De voorkeursfret ligt buiten het beschikbare fysieke fretgebied.");
  return { center, from: Math.max(Math.min(...capos), center - 2), to: Math.min(maxFret, center + 2) };
}

// src/arrangement.mjs
var SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
var NATURAL2 = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
var EPS6 = 1e-7;
var NOTE_NAME = "[A-G](?:#{1,2}|b{1,2})?";
var ROOT = new RegExp("^" + NOTE_NAME);
var mod = (n, b = 12) => (n % b + b) % b;
var pitchSort = (a, b) => a - b;
var near2 = (a, b) => Math.abs(a - b) < EPS6;
var startOf = (measure2) => measure2.beat ?? measure2.start;
var edit = /* @__PURE__ */ Symbol("score edit");
var walkdownScan = /* @__PURE__ */ Symbol("walkdown scan");
var GUITAR_TUNINGS = Object.freeze({
  standard: Object.freeze([40, 45, 50, 55, 59, 64]),
  "drop-d": Object.freeze([38, 45, 50, 55, 59, 64]),
  dadgad: Object.freeze([38, 45, 50, 55, 57, 62]),
  "open-g": Object.freeze([38, 43, 50, 55, 59, 62])
});
var spell = (value2, preferFlats = false) => (preferFlats ? FLAT : SHARP)[mod(value2)];
var normalize = (text4) => String(text4 ?? "").trim().replaceAll("\u266D", "b").replaceAll("\u266F", "#");
function pitchClass2(name) {
  const match = /^([A-G])((?:#{1,2}|b{1,2})?)$/.exec(normalize(name));
  if (!match) throw new Error(`Onbekende toon ${name}.`);
  const [, letter, sign] = match;
  return mod(NATURAL2[letter] + [...sign].reduce((n, c) => n + (c === "#" ? 1 : -1), 0));
}
function parseChord(symbol) {
  const semantic = parseHarmonyChord(symbol);
  if (semantic.status === "known") {
    const degree = (n) => semantic.degrees.find((d) => d.degree === n)?.semitones ?? null;
    const third2 = degree(3) ?? degree(2) ?? degree(4), fifth2 = degree(5), seventh2 = degree(7);
    const triad2 = degree(3) === 3 && fifth2 === 6 ? "diminished" : degree(3) === 4 && fifth2 === 8 ? "augmented" : degree(3) === 3 ? "minor" : degree(3) === 4 ? "major" : degree(2) !== null || degree(4) !== null ? "suspended" : fifth2 === 7 ? "power" : "custom";
    return { symbol: String(symbol), name: semantic.rootName, root: semantic.root, bass: semantic.bass, bassName: semantic.bassName, third: third2, fifth: fifth2, seventh: seventh2, triad: triad2, intervals: semantic.intervals, degrees: semantic.degrees };
  }
  if (semantic.status !== "unknown") return null;
  const input = normalize(symbol).replace(/\s/g, "");
  if (/^(?:N\.?C\.?|-|%)$/i.test(input)) return null;
  const match = new RegExp("^(" + NOTE_NAME + ")([^/]*)(?:/(" + NOTE_NAME + "))?$").exec(input.replace("6/9", "69"));
  if (!match) return null;
  const [, name, suffix, bassName] = match;
  let rest = suffix.replace(/[(),]/g, ""), third = 4, fifth = 7, seventh = null, triad = "major", extension = null;
  const distances = /* @__PURE__ */ new Set();
  const qualifier = /^(maj|Maj|M|△|Δ|min|m|−|-|dim|°|o|aug|\+|ø|sus2|sus4|sus)/.exec(rest)?.[0];
  if (qualifier) {
    rest = rest.slice(qualifier.length);
    if (["min", "m", "\u2212", "-"].includes(qualifier)) {
      third = 3;
      triad = "minor";
    }
    if (["dim", "\xB0", "o", "\xF8"].includes(qualifier)) {
      third = 3;
      fifth = 6;
      triad = "diminished";
    }
    if (qualifier === "\xF8") {
      seventh = 10;
      if (rest.startsWith("7")) rest = rest.slice(1);
    }
    if (["aug", "+"].includes(qualifier)) {
      fifth = 8;
      triad = "augmented";
    }
    if (qualifier.startsWith("sus")) {
      third = qualifier === "sus2" ? 2 : 5;
      triad = "suspended";
    }
  }
  const trailingMajor = triad === "minor" ? /^(maj|Maj|M|△|Δ)(?=7|9|11|13)/.exec(rest)?.[0] : null;
  if (trailingMajor) rest = rest.slice(trailingMajor.length);
  const number2 = /^(69|13|11|9|7|6|5)/.exec(rest)?.[0];
  if (number2) {
    extension = Number(number2);
    rest = rest.slice(number2.length);
  }
  const majorSeventh = trailingMajor || ["maj", "Maj", "M", "\u25B3", "\u0394"].includes(qualifier);
  if (extension === 5) {
    if (qualifier) return null;
    third = null;
    triad = "power";
  }
  if (extension === 6 || extension === 69) distances.add(9);
  if ([7, 9, 11, 13].includes(extension)) seventh = majorSeventh ? 11 : triad === "diminished" && qualifier !== "\xF8" ? 9 : 10;
  if ([9, 11, 13, 69].includes(extension)) distances.add(14);
  if ([11, 13].includes(extension)) distances.add(17);
  if (extension === 13) distances.add(21);
  while (rest) {
    const suspension = /^sus([24])?/.exec(rest);
    if (suspension) {
      third = suspension[1] === "2" ? 2 : 5;
      triad = "suspended";
      rest = rest.slice(suspension[0].length);
      continue;
    }
    const omission = /^no([35])/.exec(rest);
    if (omission) {
      if (omission[1] === "3") third = null;
      else fifth = null;
      rest = rest.slice(omission[0].length);
      continue;
    }
    const alteration = /^(add)?([#b+-]?)(5|9|11|13)/.exec(rest);
    if (!alteration) return null;
    const [token, add, sign, degree] = alteration;
    if (!add && !sign) return null;
    const base = { 5: 7, 9: 14, 11: 17, 13: 21 }[degree];
    const altered = base + (["b", "-"].includes(sign) ? -1 : ["#", "+"].includes(sign) ? 1 : 0);
    if (degree === "5" && !add) fifth = altered;
    else {
      distances.delete(base);
      distances.add(altered);
    }
    rest = rest.slice(token.length);
  }
  const root = pitchClass2(name);
  const intervals2 = [0, third, fifth, seventh, ...distances].filter((interval) => interval !== null);
  return { symbol: String(symbol), name, root, bass: bassName ? pitchClass2(bassName) : null, bassName, third, fifth, seventh, triad, intervals: intervals2 };
}
function transposeChord(symbol, semitones, preferFlats = false) {
  if (!semitones) return symbol;
  const source = normalize(symbol), quality = source.slice(ROOT.exec(source)?.[0].length ?? 0).split("/")[0];
  let result = source.replace(new RegExp("^(" + NOTE_NAME + ")|/(" + NOTE_NAME + ")$", "g"), (_match, root, bass) => `${bass ? "/" : ""}${spell(pitchClass2(root || bass) + semitones, preferFlats)}`);
  if (/^[#b][0-9]/.test(quality)) result = result.replace(quality, "(" + quality + ")");
  return result;
}
function changeChordRoot(symbol, newRoot) {
  const definition = parseChord(symbol);
  if (!definition) throw new Error("Kies een akkoord met een herkenbare grondtoon.");
  const root = normalize(newRoot);
  return transposeChord(symbol, pitchClass2(root) - definition.root, root.includes("b")).replace(ROOT, root);
}
function expectInteger(value2, min, max, label) {
  if (!Number.isInteger(value2) || value2 < min || value2 > max) throw new Error(`${label} moet tussen ${min} en ${max} liggen.`);
  return value2;
}
function openStrings(part, settings) {
  const tuning = settings.tuning ?? ((part.tuning ?? part.sourceTuning)?.length === 6 ? "source" : "standard");
  const open = Array.isArray(tuning) ? tuning : tuning === "source" ? part.tuning ?? part.sourceTuning : GUITAR_TUNINGS[tuning];
  if (!Array.isArray(open) || open.length !== 6 || open.some((note) => !Number.isInteger(note) || note < 24 || note > 88)) throw new Error("Kies een geldige zessnarige gitaarstemming.");
  const capo = expectInteger(settings.capo ?? part.capo ?? 0, 0, 12, "Capo");
  const maxFret = expectInteger(settings.maxFret ?? 24, 0, 24, "Hoogste fret");
  return { open: [...open], sounding: [...open].reverse().map((note) => note + capo), capo, maxFret: Math.min(maxFret, 24 - capo) };
}
var fretSpan = (positions) => {
  const frets = positions.map((position) => position.fret).filter((fret) => fret > 0);
  return frets.length ? Math.max(...frets) - Math.min(...frets) : 0;
};
var positionOf = (positions) => {
  const frets = positions.filter((position) => position.fret > 0).map((position) => position.fret);
  return frets.length ? Math.min(...frets) : 0;
};
function neckDistance(positions, neck2) {
  const region = harmonyNeckRegion(neck2);
  return region && positions.length ? positions.reduce((sum, { fret }) => sum + Math.max(0, region.from - fret, fret - region.to), 0) / positions.length : 0;
}
function fingeringCost(positions, neck2, previous = []) {
  let cost = fretSpan(positions) * 2;
  const location = positionOf(positions), prior = positionOf(previous);
  cost += previous.length ? Math.abs(location - prior) * 1.2 : location * 0.2;
  cost += neckDistance(positions, neck2) * 8;
  return cost + positions.reduce((sum, { fret }) => sum + fret * 0.06, 0);
}
function fingerPitches(pitches2, tuning, { maxFret = 24, neckPosition = "auto", previous = [], fixed = [], preferredStrings = [], allowPosition } = {}) {
  if (!pitches2.length) return [];
  if (pitches2.length > 6) return null;
  const notes = pitches2.map((midi, index) => ({ midi, index, string: preferredStrings[index] })).sort((a, b) => b.midi - a.midi);
  const used = new Set(fixed.map((position) => position.str));
  let best = null, bestCost = Infinity, bestNeckDistance = Infinity;
  function visit(index, positions) {
    if (index === notes.length) {
      const all = [...fixed, ...positions];
      if (fretSpan(all) > 4) return;
      const travel = positions.reduce((cost2, { str }, index2) => cost2 + (notes[index2].string && notes[index2].string !== str ? 4 : 0), 0);
      const cost = fingeringCost(all, neckPosition, previous) + travel;
      const distance = neckDistance(all, neckPosition);
      if (distance < bestNeckDistance - EPS6 || near2(distance, bestNeckDistance) && cost < bestCost) {
        bestNeckDistance = distance;
        bestCost = cost;
        best = positions;
      }
      return;
    }
    const { midi } = notes[index];
    for (const [string, open] of tuning.entries()) {
      const str = string + 1, fret = midi - open;
      if (used.has(str) || fret < 0 || fret > maxFret || !Number.isInteger(fret)) continue;
      const position = { str, fret, midi };
      if (allowPosition && !allowPosition(notes[index].index, position)) continue;
      used.add(str);
      visit(index + 1, [...positions, position]);
      used.delete(str);
    }
  }
  visit(0, []);
  return best;
}
var qualityPitches = (definition, family2) => {
  if (family2 === "shell") {
    const harmony = parseHarmonyChord(definition.symbol);
    const plainTriad = harmony.degrees?.length === 3 && harmony.degrees.every((tone) => tone.degree <= 5);
    return new Set(harmony.status === "known" ? plainTriad ? harmony.pitchClasses : harmony.requiredPitchClasses : definition.intervals.map((interval) => mod(definition.root + interval)));
  }
  const intervals2 = family2 === "power" ? [0, definition.fifth] : definition.intervals;
  return new Set(intervals2.filter((value2) => value2 !== null).map((value2) => mod(definition.root + value2)));
};
function voiceChord(symbol, tuning, settings = {}) {
  const chord = parseChord(symbol);
  if (!chord) return null;
  const { family: family2 = "auto", inversions = false, neckPosition = "auto", maxFret = 24, previous = [], fixed = [], lowestPitch = Infinity, forceBass, forceBassString, bassStrings } = settings;
  if (!["auto", "open", "barre", "power", "shell"].includes(family2)) throw new Error("Kies een bekende greepvorm.");
  const target = qualityPitches(chord, family2), allowed = new Set(target);
  const required = new Set(target);
  if (chord.bass !== null) {
    allowed.add(chord.bass);
    required.add(chord.bass);
  }
  if (forceBass !== void 0) allowed.add(mod(forceBass));
  if (required.size > 6) return null;
  const reserved = new Set(fixed.map((position) => position.str));
  const fixedPitches = new Set(fixed.map((position) => position.midi));
  const sharedClasses = new Set(settings.sharedPitchClasses || []);
  const missing = new Set([...required].filter((pc) => !sharedClasses.has(pc)));
  let best = null, minCost = Infinity, minNeckDistance = Infinity;
  const visited = /* @__PURE__ */ new Set();
  const last = maxFret || 1;
  for (let anchor = 1; anchor <= last; anchor++) {
    let visit2 = function(index, positions) {
      if (index < ranges.length) {
        for (const position of ranges[index]) visit2(index + 1, position ? [...positions, position] : positions);
        return;
      }
      if (!positions.length || positions.length + fixed.length > 6 || fretSpan([...positions, ...fixed]) > 4) return;
      const key2 = positions.map(({ str, fret }) => str + ":" + fret).join(",");
      if (visited.has(key2)) return;
      visited.add(key2);
      const sorted = [...positions].sort((a, b) => a.midi - b.midi), bass = sorted[0].midi;
      if (forceBass !== void 0 && bass !== forceBass || chord.bass !== null && mod(bass) !== chord.bass || forceBass === void 0 && chord.bass === null && !inversions && mod(bass) !== chord.root) return;
      if (forceBassString !== void 0 && !sorted.some((position) => position.midi === bass && position.str === forceBassString)) return;
      if (!bassStringMatches(sorted, bassStrings)) return;
      const pitchClasses = new Set(positions.map(({ midi }) => mod(midi)));
      if ([...missing].some((pc) => !pitchClasses.has(pc))) return;
      if (family2 === "open" && positions.every(({ fret }) => fret > 0)) return;
      if (family2 === "barre" && (positions.length < 3 || positions.filter(({ fret }) => fret === positionOf(positions)).length < 2)) return;
      if (family2 === "power" && positions.length > 3 || family2 === "shell" && positions.length > required.size) return;
      const fullFamily = family2 === "open" || family2 === "barre";
      const strings = [...new Set([...positions, ...fixed].map((position) => position.str))];
      if (fullFamily && Math.max(...strings) - Math.min(...strings) + 1 !== strings.length) return;
      const fullness = fullFamily ? Math.min(positions.length, family2 === "open" ? 5 : 6) * 2.5 + (family2 === "open" && positions.length === 6 ? 0.65 : 0) : Math.min(positions.length, family2 === "auto" ? 4 : 3) * 0.65;
      const openPedals = Number.isInteger(neckPosition) && neckPosition > 1 && family2 !== "open" ? positions.filter((position) => position.fret === 0).length * Math.min(neckPosition, 6) * 4 : 0;
      const previousBass = previous.length ? Math.min(...previous.map((position) => position.midi)) : null;
      const bassMovement = previousBass !== null ? Math.abs(bass - previousBass) * 0.8 : 0;
      const rootPreference = mod(bass) === chord.root ? 0 : previous.length ? 0.45 : 2.5;
      const cost = fingeringCost([...positions, ...fixed], neckPosition, previous) - fullness + openPedals + bassMovement + rootPreference + sorted.filter((position, i) => i && position.midi === sorted[i - 1].midi).length * 1.2;
      const distance = neckDistance([...positions, ...fixed], neckPosition);
      if ((distance < minNeckDistance - EPS6 || near2(distance, minNeckDistance) && cost < minCost) && minimumGripFingers([...positions, ...fixed]) <= 4) {
        minNeckDistance = distance;
        minCost = cost;
        best = sorted;
      }
    };
    var visit = visit2;
    const ranges = tuning.map((open, string) => {
      if (reserved.has(string + 1)) return [null];
      const frets = family2 === "barre" ? [] : [0];
      for (let fret = anchor; fret <= Math.min(anchor + 3, maxFret); fret++) frets.push(fret);
      return [null, ...frets.filter((fret) => allowed.has(mod(open + fret)) && open + fret < lowestPitch && !fixedPitches.has(open + fret)).map((fret) => ({ str: string + 1, fret, midi: open + fret }))];
    });
    visit2(0, []);
  }
  return best;
}
function createArrangementOptions(score, partId, overrides = {}) {
  const part = score?.parts?.find((part2) => part2.id === partId);
  if (!part) throw new Error("Kies een bestaande bronpartij.");
  const instrument = instrumentDefinition(part);
  return {
    mode: !instrument.guitarCapable || part.notes?.length || !part.chords?.length ? "original" : "accompaniment",
    tuning: part.tuning?.length ? "source" : "standard",
    capo: part.capo ?? 0,
    maxFret: 24,
    neckPosition: Number.isInteger(part.defaultNeckPosition) && part.defaultNeckPosition >= 1 && part.defaultNeckPosition <= 21 ? part.defaultNeckPosition : "auto",
    family: "auto",
    inversions: false,
    targetKey: part.key ?? score.key ?? "C",
    tempo: part.tempo ?? score.tempo ?? 90,
    harmonyOverrides: [],
    chordRootOverrides: [],
    noteOverrides: [],
    chordSymbolOverrides: [],
    measureOverrides: [],
    walkdownGenre: "any",
    walkdownChoices: [],
    range: null,
    ...overrides
  };
}
function selectedPassage(range) {
  if (range == null) return null;
  const { startBeat, endBeat } = range;
  if (!Number.isFinite(startBeat) || !Number.isFinite(endBeat) || startBeat < 0 || endBeat <= startBeat) throw new Error("Kies een begin en einde voor de passage.");
  return { startBeat, endBeat };
}
function sliceNotes(notes, begin, end) {
  return notes.flatMap((note) => {
    const first = Math.max(begin, note.beat), last = Math.min(end, note.beat + note.duration);
    if (last - first <= EPS6) return [];
    if (near2(first, note.beat) && near2(last, note.beat + note.duration)) return [note];
    const { tieStart, tieEnd, technique, ...shape } = note;
    return [{ ...shape, beat: first, duration: last - first }];
  });
}
function highestMelody(notes) {
  const pitch2 = (note) => note[edit]?.before ?? note.midi;
  const sorted = notes.slice().sort((a, b) => a.beat - b.beat || pitch2(b) - pitch2(a));
  const boundaries = /* @__PURE__ */ new Map();
  for (const note of sorted) {
    for (const [beat2, key2] of [[note.beat, "in"], [note.beat + note.duration, "out"]]) {
      if (!boundaries.has(beat2)) boundaries.set(beat2, { in: [], out: [] });
      boundaries.get(beat2)[key2].push(note);
    }
  }
  const points = [...boundaries.keys()].sort(pitchSort), active = /* @__PURE__ */ new Set(), result = [];
  let previous = null, fragment = null;
  for (const [index, beat2] of points.entries()) {
    const changes = boundaries.get(beat2);
    for (const note of changes.out) active.delete(note);
    for (const note of changes.in) active.add(note);
    const top = [...active].reduce((best, note) => !best || pitch2(note) > pitch2(best) || pitch2(note) === pitch2(best) && note.beat > best.beat ? note : best, null);
    const duration = (points[index + 1] ?? beat2) - beat2;
    if (previous?.tieStart && fragment && top !== previous && !near2(beat2, previous.beat + previous.duration)) delete fragment.tieStart;
    if (top && duration > EPS6) {
      if (previous === top && fragment && near2(fragment.beat + fragment.duration, beat2)) fragment.duration += duration;
      else {
        fragment = { ...top, beat: beat2, duration, ...near2(top.beat, beat2) ? {} : { technique: void 0, tieStart: void 0, tieEnd: void 0 } };
        result.push(fragment);
      }
    } else fragment = null;
    previous = top;
  }
  return result;
}
function connectTies(notes, measures, { trim = true } = {}) {
  const startLinks = /* @__PURE__ */ new Map(), endLinks = /* @__PURE__ */ new Map();
  const key2 = (note, time) => JSON.stringify([Number(time.toFixed(7)), note.midi, note.string ?? null, String(note.staff ?? 1), String(note.voice ?? 1)]);
  for (const note of notes) {
    if (note.tieEnd) startLinks.set(key2(note, note.beat), note);
    if (note.tieStart) endLinks.set(key2(note, note.beat + note.duration), note);
  }
  if (!startLinks.size && !endLinks.size) return;
  const covered = /* @__PURE__ */ new Map(), related = /* @__PURE__ */ new Map();
  const link = (outgoing, incoming) => {
    if (!outgoing || !incoming) return;
    covered.set(outgoing, (covered.get(outgoing) ?? 0) | 1);
    covered.set(incoming, (covered.get(incoming) ?? 0) | 2);
    if (outgoing[edit] && incoming[edit]) {
      if (!related.has(outgoing)) related.set(outgoing, []);
      if (!related.has(incoming)) related.set(incoming, []);
      related.get(outgoing).push(incoming);
      related.get(incoming).push(outgoing);
    }
  };
  for (const [coordinate, outgoing] of endLinks) link(outgoing, startLinks.get(coordinate));
  if (measures.some((bar) => bar.volta)) {
    const endings = /* @__PURE__ */ new Map();
    let order;
    try {
      order = performedPracticeMeasures(measures);
    } catch {
      return;
    }
    for (let index = 1; index < order.length; index++) {
      const from = measures[order[index - 1]], to = measures[order[index]];
      const end = from.start + from.length;
      if (to.volta && !near2(end, to.start)) {
        if (!endings.has(to.start)) endings.set(to.start, /* @__PURE__ */ new Set());
        endings.get(to.start).add(end);
      }
    }
    for (const incoming of startLinks.values()) {
      for (const end of endings.get(incoming.beat) ?? []) link(endLinks.get(key2(incoming, end)), incoming);
    }
  }
  if (trim) for (const note of notes) {
    const flags = covered.get(note) ?? 0;
    if (note.tieStart && !(flags & 1)) delete note.tieStart;
    if (note.tieEnd && !(flags & 2)) delete note.tieEnd;
  }
  const visited = /* @__PURE__ */ new Set();
  for (const note of related.keys()) {
    if (visited.has(note)) continue;
    const group3 = [], pending = [note];
    visited.add(note);
    while (pending.length) {
      const member = pending.pop();
      group3.push(member);
      for (const neighbor of related.get(member)) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
    const ids = [...new Set(group3.map((member) => member[edit].id))];
    if (ids.length > 1) for (const member of group3) Object.defineProperty(member, "pitchEditIds", { value: ids });
  }
}
function transposeNotes(notes, shift) {
  return notes.map((note) => {
    const midi = note.midi + shift;
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new Error("Een getransponeerde toon valt buiten het toonbereik.");
    if (!shift) return { ...note };
    const { string, fret, ...rest } = note;
    const technique = note.technique && typeof note.technique === "object" ? {
      ...note.technique,
      ...Number.isInteger(note.technique.targetMidi) ? { targetMidi: note.technique.targetMidi + shift } : {}
    } : note.technique;
    const expression2 = transposeExpressionPitches(note.expression, shift), transposed = { ...rest, midi, ...technique === void 0 ? {} : { technique }, ...expression2 ? { expression: expression2 } : {} };
    noteExpressionBendTarget(transposed);
    return transposed;
  });
}
function replacePitch(note, shift, setup) {
  if (!shift) return note;
  const midi = note.midi + shift;
  if (midi < 0 || midi > 127 || !setup.sounding.some((open) => midi >= open && midi <= open + setup.maxFret)) {
    throw new Error("Deze toonhoogte valt buiten de gekozen gitaarstemming en fretgrens.");
  }
  const { string, fret, spelling, accidental: accidental2, unplayable, technique, ...rest } = note;
  let effect = technique;
  if ((typeof technique === "string" ? technique : technique?.kind)?.includes("harmonic")) effect = void 0;
  if (technique?.kind === "bend" && Number.isInteger(technique.targetMidi)) effect = { ...technique, targetMidi: technique.targetMidi + shift };
  const expression2 = transposeExpressionPitches(note.expression, shift), changed = { ...rest, midi, [edit]: { ...note[edit], before: note.midi, preferredString: string }, ...effect === void 0 ? {} : { technique: effect }, ...expression2 ? { expression: expression2 } : {} };
  noteExpressionBendTarget(changed);
  return changed;
}
function exposeEditId(item) {
  const metadata = item[edit];
  if (metadata) {
    delete item[edit];
    Object.defineProperty(item, "editId", { value: metadata.id });
  }
  return item;
}
function measureNavigation(bar) {
  return [
    Boolean(bar.repeatStart),
    bar.repeatEnd === true ? 2 : bar.repeatEnd || 0,
    [...new Set([bar.volta].flat().filter((value2) => value2 != null))].sort(pitchSort),
    Boolean(bar.coda),
    Boolean(bar.toCoda),
    Boolean(bar.segno),
    Boolean(bar.fine),
    bar.fineOffset ?? null,
    bar.daCapo || null,
    bar.dalSegno || null,
    Boolean(bar.repeatAfterJump),
    bar.codaId || null,
    bar.toCodaId || null,
    bar.segnoId || null,
    bar.dalSegnoId || null
  ];
}
function applyMeasureOverrides(measures, overrides) {
  const seen = /* @__PURE__ */ new Set();
  for (const row of overrides || []) {
    const index = expectInteger(row.measure, 0, measures.length - 1, "Maatnummer"), bar = measures[index];
    if (seen.has(index)) throw new Error("Deze maat heeft meerdere bewerkingen.");
    seen.add(index);
    if (Object.hasOwn(row, "beginBarline")) {
      if (!["single", "double", "none"].includes(row.beginBarline)) throw new Error("Kies een enkele, dubbele of open beginstreep.");
      bar.beginBarline = row.beginBarline;
    }
    if (Object.hasOwn(row, "endBarline")) {
      if (!["single", "double", "final", "none"].includes(row.endBarline)) throw new Error("Kies een enkele, dubbele, open of slotmaatstreep.");
      delete bar.endBarline;
      delete bar.doubleBarline;
      delete bar.finalBarline;
      if (row.endBarline === "double") bar.doubleBarline = true;
      if (row.endBarline === "final") bar.finalBarline = true;
      if (row.endBarline === "single" || row.endBarline === "none") bar.endBarline = row.endBarline;
    }
    if (Object.hasOwn(row, "breakMark")) {
      if (typeof row.breakMark !== "boolean") throw new Error("Kies of deze maat een break heeft.");
      if (row.breakMark) bar.breakMark = true;
      else delete bar.breakMark;
    }
    for (const name of ["coda", "toCoda"]) {
      if (!Object.hasOwn(row, name)) continue;
      if (typeof row[name] !== "boolean") throw new Error("Kies of deze maat een coda-aanwijzing heeft.");
      if (row[name]) bar[name] = true;
      else {
        delete bar[name];
        if (name === "toCoda" && /^\s*To\s+Coda[.!]?\s*$/i.test(bar.text ?? "")) delete bar.text;
      }
    }
    if (Object.hasOwn(row, "repeatStart")) {
      if (typeof row.repeatStart !== "boolean") throw new Error("Kies of de herhaling in deze maat begint.");
      if (row.repeatStart) bar.repeatStart = true;
      else delete bar.repeatStart;
    }
    if (Object.hasOwn(row, "repeatEnd")) {
      if (row.repeatEnd === 0) delete bar.repeatEnd;
      else bar.repeatEnd = expectInteger(row.repeatEnd, 2, 16, "Herhalingen");
    }
    if (Object.hasOwn(row, "volta")) {
      const endings = row.volta;
      if (!Array.isArray(endings) || new Set(endings).size !== endings.length || endings.some((pass) => !Number.isInteger(pass) || pass < 1 || pass > 16)) {
        throw new Error("Gebruik verschillende nummers van 1 tot 16 voor de afloop.");
      }
      if (endings.length) bar.volta = [...endings].sort(pitchSort);
      else delete bar.volta;
      if (!Object.hasOwn(row, "endingText")) delete bar.endingText;
    }
    if (Object.hasOwn(row, "endingText")) {
      validateEndingText(row);
      bar.endingText = row.endingText;
    }
    for (const field of ["sectionLetter", "sectionName", "text"]) {
      if (!Object.hasOwn(row, field)) continue;
      if (typeof row[field] !== "string" || row[field].length > 120) throw new Error("Een maattekst mag maximaal 120 tekens bevatten.");
      if (row[field].trim()) bar[field] = row[field].trim();
      else {
        delete bar[field];
        if (field === "sectionName") delete bar.section;
      }
    }
  }
}
function refingerHeldNotes(active, batch, notes, assigned, finger) {
  const movable = active.filter(({ index }) => !notes[index].tieStart && !notes[index].tieEnd);
  if (!movable.length) return null;
  const moving = new Set(movable.map(({ index }) => index));
  const fixed = active.filter(({ index }) => !moving.has(index)).map((item) => item.position);
  const obstacles = movable.map(({ index }) => {
    const note = notes[index];
    return assigned.filter((prior, i) => prior.string && !moving.has(i) && prior.beat < note.beat + note.duration - EPS6 && prior.beat + prior.duration > note.beat + EPS6);
  });
  const participants = [...movable.map(({ index }) => ({ index, note: notes[index] })), ...batch];
  const positions = finger(participants, fixed, true, (index, { str, fret }) => !obstacles[index]?.some((prior) => prior.string === str || prior.fret > 0 && fret > 0 && Math.abs(prior.fret - fret) > 4));
  if (!positions) return null;
  for (const item of movable) {
    const index = positions.findIndex((position2) => position2.midi === notes[item.index].midi);
    const [position] = positions.splice(index, 1);
    item.position = position;
    assigned[item.index] = { ...assigned[item.index], string: position.str, fret: position.fret };
  }
  return positions;
}
function fingerTimeline(notes, setup, settings, preserve) {
  const sorted = notes.map((note, index) => ({ note, index })).sort((a, b) => a.note.beat - b.note.beat || a.index - b.index);
  let active = [], previous = [], unplayable = 0;
  const assigned = Array(notes.length);
  for (let index = 0; index < sorted.length; ) {
    const beat2 = sorted[index].note.beat, batch = [];
    while (index < sorted.length && near2(sorted[index].note.beat, beat2)) batch.push(sorted[index++]);
    const ties = active.filter((item) => item.tieStart && near2(item.until, beat2));
    active = active.filter((item) => item.until > beat2 + EPS6);
    const held = active.map((item) => item.position), pinned = /* @__PURE__ */ new Map();
    for (const row of batch) {
      const { note } = row;
      const matchingTie = note.tieEnd ? ties.findIndex((item) => item.position.midi === note.midi && String(item.staff ?? 1) === String(note.staff ?? 1) && String(item.voice ?? 1) === String(note.voice ?? 1) && (!preserve || !note.string || item.position.str === note.string)) : -1;
      if (preserve && Number.isInteger(note.string) && note.string >= 1 && note.string <= 6 && Number.isInteger(note.fret) && note.fret >= 0 && note.fret <= 36 && (setup.sounding[note.string - 1] + note.fret === note.midi || note.technique && /harmonic/.test(JSON.stringify(note.technique)))) {
        pinned.set(row, { str: note.string, fret: note.fret, midi: note.midi });
        if (matchingTie >= 0) ties.splice(matchingTie, 1);
      } else if (matchingTie >= 0) pinned.set(row, ties.splice(matchingTie, 1)[0].position);
    }
    const fixedSource = [...pinned.values()];
    const occupied = /* @__PURE__ */ new Set();
    const fits = [...held, ...fixedSource].every((position) => {
      if (occupied.has(position.str)) return false;
      occupied.add(position.str);
      return true;
    });
    const missing = batch.filter((row) => !pinned.has(row));
    const finger = (rows2, fixed, keepStrings = false, allowPosition) => fingerPitches(rows2.map(({ note }) => note.midi), setup.sounding, {
      maxFret: setup.maxFret,
      neckPosition: settings.neckPosition,
      previous,
      fixed,
      preferredStrings: rows2.map(({ note }) => note[edit]?.preferredString ?? (keepStrings ? note.string : void 0)),
      allowPosition
    });
    let positions = fits ? finger(missing, [...held, ...fixedSource]) : null;
    const pitchEdited = batch.some(({ note }) => note[edit]?.before !== void 0) || active.some((item) => item.edited);
    if (pitchEdited && !positions) {
      positions = finger(batch, held, true);
      if (!positions) positions = refingerHeldNotes(active, batch, notes, assigned, finger);
      if (!positions) throw new Error("Deze toon kan niet tegelijk met de andere noten worden gespeeld op de gekozen gitaar.");
      pinned.clear();
    }
    const free = [...positions || []];
    for (const row of batch) {
      const note = row.note, found = free.findIndex((position2) => position2.midi === note.midi);
      const position = fits && pinned.has(row) ? pinned.get(row) : !pinned.has(row) && found >= 0 ? free.splice(found, 1)[0] : null;
      const { string, fret, ...payload } = note;
      if (position) {
        assigned[row.index] = { ...payload, string: position.str, fret: position.fret };
        active.push({ position, index: row.index, until: beat2 + note.duration, tieStart: note.tieStart, staff: note.staff, voice: note.voice, edited: note[edit]?.before !== void 0 });
      } else {
        assigned[row.index] = { ...payload, unplayable: true };
        unplayable++;
      }
    }
    if (positions?.length || pinned.size) previous = [...positions || [], ...pinned.values()];
  }
  return { notes: assigned, unplayable };
}
var recipes = Object.freeze({
  rock: [{ name: "Chromatisch", steps: [0, 1, 2] }, { name: "Hele tonen", steps: [0, 2, 4] }],
  acoustic: [{ name: "Korte daling", steps: [0, 1, 3] }, { name: "Hele tonen", steps: [0, 2, 4] }],
  blues: [{ name: "Chromatische kleine terts", steps: [0, 1, 2, 3] }, { name: "Korte bluesdaling", steps: [0, 1, 3] }, { name: "Chromatisch", steps: [0, 1, 2] }],
  jazz: [{ name: "Chromatische kleine terts", steps: [0, 1, 2, 3] }, { name: "Chromatische grote terts", steps: [0, 1, 2, 3, 4] }, { name: "Hele tonen", steps: [0, 2, 4] }],
  classical: [{ name: "Dalende tonen", steps: [0, 2, 3] }, { name: "Hele tonen", steps: [0, 2, 4] }]
});
function walkdownContext(notes, setup, settings, measureGrid) {
  const repeats = measureGrid.filter((bar) => bar.repeatEnd).map((bar) => startOf(bar) + (bar.length ?? bar.duration));
  const crossesRepeat = (from, to) => repeats.some((beat2) => beat2 > from + EPS6 && beat2 <= to + EPS6);
  const bassAt = /* @__PURE__ */ new Map();
  for (const note of notes) if (!bassAt.has(note.beat) || bassAt.get(note.beat).midi > note.midi) bassAt.set(note.beat, note);
  const bass = [...bassAt.values()].sort((a, b) => a.beat - b.beat);
  const { walkdownGenre: genre, neckPosition, family: family2, inversions, harmonyOverrides } = settings;
  const previewSetup = {
    tuning: setup.sounding,
    open: setup.open,
    capo: setup.capo,
    maxFret: setup.maxFret,
    neckPosition,
    family: family2,
    inversions,
    harmonyOverrides
  };
  const choices = new Map((settings.walkdownChoices || []).map((choice2) => [choice2.id, choice2]));
  return { bass, genre, previewSetup, crossesRepeat, choices };
}
function chordWalkdowns(chords, { bass, genre, previewSetup, crossesRepeat }) {
  const candidates = [];
  const patterns = genre === "any" ? Object.values(recipes).flat() : recipes[genre] ?? [];
  for (const [index, from] of chords.entries()) {
    const to = chords[index + 1], a = parseChord(from.symbol), b = parseChord(to?.symbol);
    if (!to || !a || !b || to.beat <= from.beat) continue;
    if (crossesRepeat(from.beat, to.beat)) continue;
    const interval = mod((a.bass ?? a.root) - (b.bass ?? b.root));
    const begin = bass.findIndex((note) => near2(note.beat, from.beat)), end = bass.findIndex((note) => near2(note.beat, to.beat));
    const existing = begin >= 0 && end >= begin + 2 ? bass.slice(begin, end + 1) : [];
    const observed = existing.length && existing.every((note, i) => !i || note.midi < existing[i - 1].midi) && mod(existing[0].midi) === (a.bass ?? a.root) && mod(existing.at(-1).midi) === (b.bass ?? b.root) ? existing : [];
    const id = `walk:${from.beat}:${to.beat}`;
    const variants = [];
    const duration = to.beat - from.beat, base = previewSetup.tuning.at(-1);
    for (const { name, steps } of patterns) {
      if (steps.at(-1) !== interval || duration < 0.5 * (steps.length - 1)) continue;
      const fret = Array.from({ length: previewSetup.maxFret + 1 }, (_, n) => n).find((n) => n >= interval && mod(base + n) === (a.bass ?? a.root));
      if (fret === void 0) continue;
      const key2 = steps.join("-");
      if (variants.some((v) => v.id === key2)) continue;
      const gap = Math.min(1, duration / (steps.length - 1));
      const path = steps.map((step, i) => ({ beat: i === 0 ? from.beat : to.beat - gap * (steps.length - 1 - i), midi: base + fret - step, string: 6, fret: fret - step }));
      variants.push({ id: key2, name, path });
    }
    if (observed.length || variants.length) candidates.push({ id, from, to, genre, origin: "chords", observed, variants, previewSetup });
  }
  return candidates;
}
function observedWalkdowns(bass, chordCandidates, { genre, previewSetup, crossesRepeat }) {
  const candidates = [];
  const signature = (path) => path.map((note) => `${note.beat.toFixed(7)}:${note.midi}`).join("|");
  const known = new Set(chordCandidates.filter((candidate) => candidate.observed.length).map((candidate) => signature(candidate.observed)));
  for (let index = 0; index + 2 < bass.length; index++) {
    const from = bass[index];
    let end = index + 1;
    while (end < bass.length && bass[end].midi < bass[end - 1].midi && from.midi - bass[end].midi <= 5 && bass[end].beat - from.beat <= 8 && !crossesRepeat(from.beat, bass[end].beat)) end++;
    if (end - index < 3) continue;
    const observed = bass.slice(index, end), to = observed.at(-1);
    if (!known.has(signature(observed))) candidates.push({ id: `source:${from.beat}:${to.beat}`, from, to, genre, origin: "notes", observed, variants: [], previewSetup });
    index = end - 2;
  }
  return candidates;
}
function finalizeWalkdown(candidate, choices) {
  const choice2 = choices.get(candidate.id);
  if (choice2) candidate.choice = choice2.action;
  [candidate.from, candidate.to, ...candidate.observed].forEach(exposeEditId);
  return candidate;
}
var chordStop = (chord, next, end) => Math.min(
  next?.beat ?? end,
  (chord.strumming || rhythmSymbol(chord.symbol) || chord.strummingMaterialized === false) && chord.duration > 0 ? chord.beat + chord.duration : Infinity
);
function withoutAuthoredRhythmAccompaniment(notes, spans) {
  if (!spans.length) return notes;
  return notes.flatMap((note) => {
    if ((note.role ?? note.harmonyRole) !== "accompaniment") return [note];
    const result = [], end = note.beat + note.duration;
    let first = 0, last = spans.length;
    while (first < last) {
      const middle = first + last >> 1;
      if (spans[middle].stop <= note.beat + EPS6) first = middle + 1;
      else last = middle;
    }
    let beat2 = note.beat;
    for (let i = first; i < spans.length && spans[i].start < end - EPS6; i++) {
      const span = spans[i];
      if (span.start > beat2 + EPS6) result.push(...sliceNotes([note], beat2, span.start));
      beat2 = Math.max(beat2, span.stop);
    }
    if (beat2 < end - EPS6) result.push(...sliceNotes([note], beat2, end));
    return result;
  });
}
function buildHarmony(chords, end, setup, settings, melody2, candidates, choices, warnings, authored) {
  const entries = /* @__PURE__ */ new Map();
  const globalPreferences = effectiveChordPreferences(settings, {}, []), hasLocalRules = Boolean(settings.harmonyOverrides?.length);
  let previous = [], previousGlobal = [], reduced = 0, melodyOffset = 0;
  for (const [index, chord] of chords.entries()) {
    if (authored && !authored.has(chord)) continue;
    const rhythm = rhythmSymbol(chord.symbol), stop = chordStop(chord, chords[index + 1], end);
    if (!(stop > chord.beat)) continue;
    if (rhythm === "mute") {
      entries.set(chord.beat, { chord, stop, shape: [] });
      continue;
    }
    if (!parseChord(chord.symbol)) continue;
    while (melodyOffset < melody2.length && melody2[melodyOffset].beat + melody2[melodyOffset].duration <= chord.beat + EPS6) melodyOffset++;
    const active = [];
    for (let i = melodyOffset; i < melody2.length && melody2[i].beat < stop - EPS6; i++) if (melody2[i].beat + melody2[i].duration > chord.beat + EPS6) active.push(melody2[i]);
    const fixed = active.filter((note) => note.string).map((note) => ({ str: note.string, midi: note.midi, fret: note.fret }));
    const constrained = [...new Map(fixed.map((position) => [position.str, position])).values()];
    const lowestPitch = active.reduce((pitch2, note) => Math.min(pitch2, note.midi), Infinity);
    const sharedPitchClasses = active.filter((note) => note.beat <= chord.beat + EPS6 && note.beat + note.duration >= stop - EPS6).map((note) => mod(note.midi));
    const localPreferences = effectiveChordPreferences(settings, chord);
    const localDiffers = Object.keys(globalPreferences).some((field) => localPreferences[field] !== globalPreferences[field]);
    const canSound = (position) => fixed.every((other) => other.str !== position.str && other.midi > position.midi && (other.fret === 0 || position.fret === 0 || Math.abs(other.fret - position.fret) <= 4));
    const resolve = (preferences, prior) => {
      const bassStrings = chord.strumming?.bassStrings;
      const voiceSettings = { ...settings, ...preferences, maxFret: setup.maxFret, previous: prior, fixed: constrained, lowestPitch, sharedPitchClasses, bassStrings };
      const choose2 = (constraint) => {
        if (active.some((note) => note.unplayable)) return null;
        const grip = voiceChord(chord.symbol, setup.sounding, { ...voiceSettings, ...constraint });
        return grip?.every(canSound) ? grip : null;
      };
      let shape2 = choose2(), wasReduced = false;
      if (!shape2 && active.length && settings.mode === "combined") {
        const definition = parseChord(chord.symbol), pitch2 = definition.bass ?? definition.root;
        const possible = setup.sounding.flatMap((open, string) => Array.from({ length: setup.maxFret + 1 }, (_, fret) => ({ str: string + 1, fret, midi: open + fret }))).filter((position) => mod(position.midi) === pitch2 && position.midi < lowestPitch && !active.some((note) => note.unplayable) && canSound(position) && bassStringMatches([position], bassStrings));
        if (possible.length) {
          shape2 = [possible.sort((a, b) => fingeringCost([a], preferences.neckPosition, prior) - fingeringCost([b], preferences.neckPosition, prior))[0]];
          wasReduced = true;
        }
      }
      return { shape: shape2, choose: choose2, wasReduced };
    };
    const baseline = hasLocalRules ? resolve(globalPreferences, previousGlobal) : null;
    const result = baseline && !localDiffers ? baseline : resolve(localPreferences, previous);
    let { shape, choose } = result;
    const explicit = (settings.voicingOverrides ?? []).find((row) => near2(row.beat, chord.beat));
    if (explicit) {
      if (!Array.isArray(explicit.frets) || explicit.frets.length !== 6) throw Error("De gekozen greep heeft geen geldige snaarindeling.");
      const manual = explicit.frets.flatMap((fret, index2) => fret === null ? [] : [{ str: 6 - index2, fret, midi: setup.sounding[5 - index2] + fret }]);
      const definition = parseChord(chord.symbol), allowed = new Set(definition.intervals.map((n) => mod(definition.root + n)));
      if (definition.bass !== null) allowed.add(definition.bass);
      if (!manual.length || manual.some((n) => !Number.isInteger(n.fret) || n.fret < 0 || n.fret > setup.maxFret || !allowed.has(mod(n.midi)) || !canSound(n)) || minimumGripFingers(manual) > 4 || !bassStringMatches(manual, chord.strumming?.bassStrings) || definition.bass !== null && mod(Math.min(...manual.map((n) => n.midi))) !== definition.bass) throw Error("De gekozen greep past niet meer bij dit akkoord, de stemming, de capo of de bassnaren. Herstel de automatische greep of kies een andere.");
      shape = manual;
      choose = (constraint) => manual.some((note) => note.midi === constraint.forceBass && (constraint.forceBassString === void 0 || note.str === constraint.forceBassString)) && Math.min(...manual.map((note) => note.midi)) === constraint.forceBass ? manual : null;
    }
    if (result.wasReduced && !explicit) reduced++;
    entries.set(chord.beat, { chord, stop, shape, choose, canSound });
    if (shape) previous = shape;
    if (baseline?.shape) previousGlobal = baseline.shape;
  }
  let conflicts = 0;
  for (const candidate of candidates) {
    const choice2 = choices.get(candidate.id);
    if (choice2?.action !== "apply") continue;
    const variant = candidate.variants.find((variant2) => variant2.id === choice2.variant);
    const from = entries.get(candidate.from.beat), to = entries.get(candidate.to.beat);
    if (!variant || !from || !to) {
      conflicts++;
      continue;
    }
    const first = variant.path[0], last = variant.path.at(-1);
    const texture = choice2.texture ?? "combined";
    const passing = texture === "chords" ? [] : variant.path.slice(1, -1);
    const firstGrip = from.anchor === void 0 ? from.choose({ forceBass: first.midi, forceBassString: first.string }) : from.anchor === first.midi ? from.shape : null;
    const lastGrip = to.anchor === void 0 ? to.choose({ forceBass: last.midi, forceBassString: last.string }) : to.anchor === last.midi ? to.shape : null;
    if (!firstGrip || !lastGrip || !passing.every((note) => from.canSound({ ...note, str: note.string }))) {
      conflicts++;
      continue;
    }
    from.shape = firstGrip;
    from.anchor = first.midi;
    from.passing = passing;
    from.texture = texture;
    to.shape = lastGrip;
    to.anchor = last.midi;
    candidate.applied = true;
  }
  const items = [];
  let missing = 0, previousChord;
  for (const { chord, stop, shape, passing = [], texture } of entries.values()) {
    if (!shape) {
      missing++;
      previousChord = null;
      continue;
    }
    const grip = texture === "notes" ? shape.slice(0, 1) : shape;
    const end2 = passing[0]?.beat ?? stop;
    continueStrum(items, previousChord, chord, end2);
    const strummed = strumChordNotes(grip, chord, end2, { open: setup.sounding, root: parseChord(chord.symbol)?.root, maxFret: setup.maxFret });
    for (const [index, { str, ...note }] of strummed.entries()) items.push({
      ...note,
      string: note.string ?? str,
      role: "accompaniment",
      chord: chord.symbol,
      [edit]: { id: `accompaniment:${chord.beat}:${index}` }
    });
    for (const [index, note] of passing.entries()) items.push({
      ...note,
      duration: (passing[index + 1]?.beat ?? stop) - note.beat,
      role: "walkdown",
      [edit]: { id: `walkdown:${note.beat}:${index}` }
    });
    previousChord = passing.length ? null : chord;
  }
  if (missing) warnings.push(`${missing} akkoordwissels hebben geen speelbare greep met deze instelling.`);
  if (reduced) warnings.push(`Bij ${reduced} akkoordwissels klinkt een basnoot onder de melodie omdat een volledige greep niet past.`);
  if (conflicts) warnings.push("Een of meer gekozen basovergangen passen niet bij de grepen of overlappen een naburige overgang.");
  if (settings.family === "power" || (settings.harmonyOverrides || []).some((row) => row.family === "power")) warnings.push("Powerchords gebruiken de grondtoon en kwint. De oorspronkelijke akkoordnamen blijven zichtbaar.");
  return items;
}
function independentScore(score, part) {
  if (!part.independent && !part.tempoMap && !part.tempo && !part.performanceOrder) return score;
  const result = {
    ...score,
    title: part.title ?? score.title,
    measures: part.measures ?? score.measures,
    key: part.key ?? score.key,
    mode: part.mode ?? score.mode,
    tempo: part.tempo ?? score.tempo,
    tempoMap: part.tempoMap ?? score.tempoMap,
    origin: part.origin ?? score.origin,
    formText: part.formText ?? score.formText,
    composer: part.composer ?? score.composer
  };
  if (part.performanceOrder) result.performanceOrder = part.performanceOrder;
  else if (part.independent) delete result.performanceOrder;
  if (part.independent) {
    result.rhythmUnknown = part.rhythmUnknown ?? false;
    result.warnings = part.warnings ?? [];
    if (part.recognition) result.recognition = part.recognition;
    else delete result.recognition;
  }
  return result;
}
function arrangeInstrumentPart(score, source, options) {
  const definition = instrumentDefinition(source, options), warnings = [...score.warnings ?? []], measures = structuredClone(source.measures ?? score.measures);
  if (!["original", "melody"].includes(options.mode)) throw Error("Deze partij behoudt haar eigen instrument. Gitaarbegeleiding vraagt een gitaarpartij.");
  const shift = definition.percussion ? 0 : mod(pitchClass2(options.targetKey) - pitchClass2(source.key ?? score.key ?? "C") + 6) - 6;
  if (definition.percussion && ((options.noteOverrides ?? []).some((n) => n.shift) || options.targetKey !== (source.key ?? score.key ?? "C"))) throw Error("Slagwerk gebruikt GM-slagwerknoten; toonladdertranspositie is hier niet van toepassing.");
  const edits = new Map((options.noteOverrides ?? []).map((row) => [row.id, expectInteger(row.shift, -127, 127, "Toonhoogtewijziging")]));
  let notes = (source.notes ?? []).map((original, index) => {
    const delta = edits.get(`source:${index}`) ?? 0, note = transposeNotes([original], shift + delta)[0];
    if (delta) {
      delete note.spelling;
      delete note.accidental;
      delete note.string;
      delete note.fret;
    }
    if (shift) {
      delete note.string;
      delete note.fret;
    }
    if (definition.percussion) note.unpitched = true;
    note[edit] = { id: `source:${index}` };
    return note;
  });
  if (options.mode === "melody" && !definition.percussion) notes = highestMelody(notes);
  notes = applyExpressionOverrides(notes.map(exposeEditId), options.expressionOverrides ?? []);
  const chordEdits = new Map((options.chordSymbolOverrides ?? []).map((r) => [r.id, r]));
  const chords = (source.chords ?? []).map((chord, index) => {
    const change = chordEdits.get(`chord:${index}`);
    return exposeEditId({
      ...chord,
      symbol: transposeChord(change?.symbol ?? chord.symbol, shift - (change?.transposition ?? 0), String(options.targetKey).includes("b")),
      [edit]: { id: `chord:${index}` }
    });
  });
  applyMeasureOverrides(measures, options.measureOverrides);
  if (shift) {
    for (const bar of measures) if (bar.key) bar.key = transposeChord(bar.key, shift, String(options.targetKey).includes("b"));
  }
  const tempo = Number(options.tempo);
  if (!Number.isFinite(tempo) || tempo < 15 || tempo > 1e3) throw Error("Kies een geldig tempo.");
  const factor = tempo / (score.tempo || tempo), points = new Map((score.tempoMap ?? []).map((p) => [p.beat, { ...p, bpm: p.bpm * factor, ...p.beforeBpm === void 0 ? {} : { beforeBpm: p.beforeBpm * factor } }]));
  if (!points.has(0)) points.set(0, { beat: 0, bpm: tempo });
  for (const p of options.tempoOverrides ?? []) {
    const bar = measures[p.measure - 1];
    if (!bar || !Number.isFinite(p.bpm) || p.bpm < 15 || p.bpm > 1e3) throw Error("Een bewerkt tempopunt is ongeldig.");
    points.set(bar.start, { beat: bar.start, bpm: p.bpm, ...p.transition ? { transition: p.transition } : {}, ...p.beforeBpm === void 0 ? {} : { beforeBpm: p.beforeBpm } });
  }
  const part = {
    ...structuredClone(source),
    program: definition.program,
    percussion: definition.percussion,
    channel: definition.channel,
    clef: definition.clef,
    clefLine: definition.clefLine,
    writtenOctaveShift: definition.writtenOctaveShift,
    key: options.targetKey,
    notes,
    chords,
    ...source.measures ? { measures } : {}
  };
  const arranged = { ...score, key: options.targetKey, openingKeyUnknown: unknownSourceKey(score, source, options), tempo, tempoMap: [...points.values()].sort((a, b) => a.beat - b.beat), measures, parts: [part], warnings };
  if ((options.measureOverrides ?? []).some((p) => Object.keys(p).some((k) => ["repeatStart", "repeatEnd", "volta", "coda", "toCoda"].includes(k)))) delete arranged.performanceOrder;
  return { score: arranged, part, options, warnings, walkdowns: [], transposition: shift };
}
var unknownSourceKey = (score, part, options) => !(part.key ?? score.key) && options.targetKey === "C";
function arrangeScore(score, partId, settings = {}) {
  const source = score?.parts?.find((part2) => part2.id === partId);
  if (!source) throw new Error("Kies een bestaande bronpartij.");
  score = independentScore(score, source);
  const options = createArrangementOptions(score, partId, settings);
  if (!instrumentDefinition(source).guitarCapable) return arrangeInstrumentPart(score, source, options);
  if (!["original", "melody", "accompaniment", "combined"].includes(options.mode)) throw new Error("Kies een bestaande gitaarbewerking.");
  const warnings = [...score.warnings || []], setup = openStrings(source, options);
  if (options.neckPosition !== "auto") expectInteger(options.neckPosition, 1, 21, "Halspositie");
  const sourceKey = source.key ?? score.key ?? "C", sourceMode = source.mode ?? (source.key ? "major" : score.mode);
  const shift = mod(pitchClass2(options.targetKey) - pitchClass2(sourceKey) + 6) - 6;
  const sourceNotes = source.notes || [];
  if (sourceNotes.some((note) => !Number.isFinite(note.beat) || !Number.isFinite(note.duration) || note.beat < 0 || note.duration <= 0)) throw new Error("Een bronnoot heeft ongeldige timing.");
  const pitchEdits = new Map((options.noteOverrides || []).map((row) => [row.id, expectInteger(row.shift, -127, 127, "Toonhoogtewijziging")]));
  const notes = transposeNotes(sourceNotes, shift).map((note, index) => {
    note[edit] = { id: `source:${index}` };
    return replacePitch(note, pitchEdits.get(note[edit].id), setup);
  });
  const passage = options.mode === "original" ? null : selectedPassage(options.range);
  const chordEdits = new Map((options.chordSymbolOverrides || []).map((row) => {
    const symbol = String(row.symbol ?? "").trim();
    if (symbol.length > 60 || !parseChord(symbol) && parseHarmonyChord(symbol).status !== "none") throw new Error("Voer een herkenbaar akkoord in, bijvoorbeeld D7, Am7 of Bbmaj7/F.");
    const transposition = expectInteger(row.transposition ?? 0, -6, 5, "Transpositie");
    return [row.id, { symbol, transposition }];
  }));
  const originalChords = (source.chords || []).map((chord, index) => ({ ...chord, [edit]: { id: `chord:${index}` } })).sort((a, b) => a.beat - b.beat);
  const preferFlats = String(options.targetKey).includes("b");
  const chords = originalChords.map((chord) => {
    const local = (options.chordRootOverrides || []).find((row) => near2(row.beat, chord.beat));
    const { symbol, transposition } = chordEdits.get(chord[edit].id) ?? { symbol: chord.symbol, transposition: 0 };
    if (!local) return { ...chord, symbol: transposeChord(symbol, shift - transposition, preferFlats) };
    const base = transposeChord(symbol, -transposition, String(sourceKey).includes("b"));
    return { ...chord, symbol: transposeChord(changeChordRoot(base, local.root), shift, preferFlats) };
  });
  const selectedNotes = passage ? sliceNotes(notes, passage.startBeat, passage.endBeat) : notes;
  const selectedChords = passage ? chords.filter((chord) => chord.beat >= passage.startBeat - EPS6 && chord.beat < passage.endBeat - EPS6) : chords;
  if (passage && (!selectedChords.length || selectedChords[0].beat > passage.startBeat + EPS6)) {
    const held = chords.findLast((chord) => chord.beat < passage.startBeat - EPS6);
    if (held) selectedChords.unshift({ ...held, beat: passage.startBeat });
  }
  const hasHarmony = selectedChords.some((chord) => parseChord(chord.symbol));
  if (["accompaniment", "combined"].includes(options.mode) && !hasHarmony && (!selectedChords.length || selectedChords.some((c) => parseHarmonyChord(c.symbol).status !== "none"))) throw new Error("Voor akkoordbegeleiding zijn herkenbare bronakkoorden nodig.");
  if (["melody", "combined"].includes(options.mode) && !selectedNotes.length) throw new Error("Voor melodiebewerking zijn bronnoten nodig.");
  const harmonyMode = ["accompaniment", "combined"].includes(options.mode);
  if (harmonyMode) {
    const unknown = new Set(selectedChords.filter((chord) => !parseChord(chord.symbol) && !rhythmSymbol(chord.symbol) && normalize(chord.symbol) !== "%").map((chord) => chord.symbol));
    if (unknown.size) warnings.push(`Geen greep berekend voor onbekende akkoordnamen: ${[...unknown].join(", ")}.`);
  }
  const melodic = options.mode === "melody" || options.mode === "combined";
  const settingsPreserve = source.instrument === "guitar" && !shift && (source.tuning ?? GUITAR_TUNINGS.standard).every((midi, i) => midi === setup.open[i]) && setup.capo === (source.capo ?? 0);
  const melodyNotes = options.mode === "melody" ? highestMelody(selectedNotes) : selectedNotes;
  const lead = options.mode === "accompaniment" ? { notes: [], unplayable: 0 } : fingerTimeline(melodyNotes, setup, options, ["original", "combined"].includes(options.mode) && settingsPreserve);
  if (lead.unplayable) warnings.push(`${lead.unplayable} bronnoten hebben geen speelbare tabpositie. De toonhoogten blijven in de partij.`);
  if (options.mode === "original" && settingsPreserve && lead.notes.some((note) => note.fret > setup.maxFret)) warnings.push("De oorspronkelijke partij gebruikt frets boven de gekozen fretgrens. Deze bronposities zijn behouden.");
  const noteIdentity = (note) => `${note.beat.toFixed(7)}:${note.duration.toFixed(7)}:${note.midi}`;
  const melodicIdentity = melodic ? new Set(melodyNotes.map(noteIdentity)) : null;
  if (melodic && (selectedNotes.length !== melodyNotes.length || selectedNotes.some((note) => !melodicIdentity.has(noteIdentity(note))))) {
    warnings.push("De melodiebewerking volgt bij meerstemmigheid de hoogste klinkende toon.");
  }
  if ((options.chordRootOverrides || []).length) warnings.push("De grondtoon van een of meer akkoorden is gewijzigd in deze bewerking.");
  const sourceMeasures = source.measures ?? score.measures ?? [];
  const measures = structuredClone(sourceMeasures);
  applyMeasureOverrides(measures, options.measureOverrides);
  const reviewedRouteChanged = Object.hasOwn(score, "performanceOrder") && (options.measureOverrides || []).some(({ measure: measure2 }) => JSON.stringify(measureNavigation(sourceMeasures[measure2])) !== JSON.stringify(measureNavigation(measures[measure2])));
  if (reviewedRouteChanged) warnings.push("De uitvoeringsroute wordt nu uit de gewijzigde herhalings- en navigatietekens afgeleid. Controleer de afspeelvolgorde.");
  if (shift) for (const measure2 of measures) {
    if (measure2.key) measure2.key = transposeChord(measure2.key, shift, preferFlats);
  }
  const context = walkdownContext(notes, setup, options, measures);
  const walkdowns = chordWalkdowns(chords, context);
  walkdowns.push(...observedWalkdowns(context.bass, walkdowns, context));
  const end = Math.max(
    0,
    ...measures.map((bar) => startOf(bar) + (bar.length ?? bar.duration)),
    notes.reduce((n, note) => Math.max(n, note.beat + note.duration), 0),
    !measures.length && chords.length ? chords.at(-1).beat + 1 : 0
  );
  if (passage && passage.endBeat > end + EPS6) throw new Error("Het einde van de passage valt buiten de partij.");
  const applicable = passage ? walkdowns.filter((candidate) => candidate.from.beat >= passage.startBeat - EPS6 && candidate.to.beat < passage.endBeat - EPS6) : walkdowns;
  let generated = [];
  if (harmonyMode) generated = buildHarmony(selectedChords, passage?.endBeat ?? end, setup, options, lead.notes, applicable, context.choices, warnings);
  else if (options.mode === "original") {
    const pending = new Set(selectedChords.filter((chord) => chord.strummingMaterialized === false));
    if (pending.size) {
      const spans = selectedChords.flatMap((chord, i) => pending.has(chord) ? [{ start: chord.beat, stop: chordStop(chord, selectedChords[i + 1], end) }] : []);
      lead.notes = withoutAuthoredRhythmAccompaniment(lead.notes, spans);
      generated = buildHarmony(selectedChords, end, setup, { ...options, mode: "combined" }, lead.notes, [], context.choices, warnings, pending);
    }
  }
  let arrangedNotes = [...lead.notes, ...generated];
  for (const note of arrangedNotes) {
    if (note.role !== "accompaniment") continue;
    const bar = measures.find((bar2) => note.beat >= bar2.start - EPS6 && note.beat < bar2.start + bar2.length - EPS6);
    if (bar?.referenceOnly) note.playbackMuted = true;
    const instruction = bar?.conditionalHarmonyInstruction;
    if (instruction?.omitOnFinalPass) {
      const expected = transposeChord(instruction.symbol, shift, options.targetKey.includes("b"));
      if (note.chord === expected || sameHarmony(parseHarmonyChord(note.chord), parseHarmonyChord(expected))) note.omitOnFinalPass = true;
    }
  }
  if (passage) {
    const outside = [...sliceNotes(notes, 0, passage.startBeat), ...sliceNotes(notes, passage.endBeat, Infinity)];
    const unaffected = fingerTimeline(outside, setup, options, settingsPreserve);
    arrangedNotes.push(...unaffected.notes);
    warnings.push("De speelwijze is toegepast op de gekozen passage. De overige bronnoten blijven behouden.");
    if (unaffected.unplayable) warnings.push(`${unaffected.unplayable} bronnoten buiten de passage hebben geen tabpositie.`);
  }
  if (generated.some((note) => pitchEdits.get(note[edit].id))) {
    arrangedNotes = fingerTimeline(arrangedNotes.map((note) => note.role ? replacePitch(note, pitchEdits.get(note[edit]?.id), setup) : note), setup, options, true).notes;
  }
  connectTies(arrangedNotes, measures, { trim: options.mode !== "original" || arrangedNotes.some((note) => note[edit]?.before !== void 0) });
  for (const candidate of walkdowns) finalizeWalkdown(candidate, context.choices);
  const definition = instrumentDefinition(source, options);
  const part = {
    ...source,
    instrument: "guitar",
    program: definition.program,
    clef: definition.clef,
    clefLine: definition.clefLine,
    writtenOctaveShift: definition.writtenOctaveShift,
    tuning: setup.open,
    capo: setup.capo,
    key: options.targetKey,
    mode: sourceMode,
    ...source.graceNotes ? { graceNotes: transposeNotes(source.graceNotes, shift) } : {},
    ...source.measures ? { measures } : {},
    notes: applyExpressionOverrides(arrangedNotes.map(exposeEditId), options.expressionOverrides ?? []).sort((a, b) => a.beat - b.beat || a.midi - b.midi),
    chords: chords.map(exposeEditId)
  };
  const tempo = Number(options.tempo);
  if (!Number.isFinite(tempo) || tempo <= 0 || tempo > 1e3) throw new Error("Kies een geldig tempo.");
  const tempoFactor = tempo / (score.tempo || tempo);
  const tempoByBeat = new Map((score.tempoMap || []).map((change) => [change.beat, { ...change, bpm: change.bpm * tempoFactor, ...change.beforeBpm === void 0 ? {} : { beforeBpm: change.beforeBpm * tempoFactor } }]));
  if (!tempoByBeat.has(0)) tempoByBeat.set(0, { beat: 0, bpm: tempo });
  for (const change of options.tempoOverrides || []) {
    const bar = measures[change.measure - 1];
    if (!bar || !Number.isFinite(change.bpm) || change.bpm < 15 || change.bpm > 1e3 || change.transition !== void 0 && !["step", "linear"].includes(change.transition) || change.beforeBpm !== void 0 && (!Number.isFinite(change.beforeBpm) || change.beforeBpm < 15 || change.beforeBpm > 1e3 || change.transition !== "linear")) throw Error("Een bewerkt tempopunt is ongeldig.");
    tempoByBeat.set(bar.start, { beat: bar.start, bpm: change.bpm, ...change.transition ? { transition: change.transition } : {}, ...change.beforeBpm === void 0 ? {} : { beforeBpm: change.beforeBpm } });
  }
  const tempoMap = [...tempoByBeat.values()].sort((a, b) => a.beat - b.beat);
  const arranged = { ...score, key: options.targetKey, openingKeyUnknown: unknownSourceKey(score, source, options), mode: sourceMode, tempo: tempoMap[0]?.beat === 0 ? tempoMap[0].bpm : tempo, tempoMap, measures, parts: [part], warnings };
  if (reviewedRouteChanged) delete arranged.performanceOrder;
  return { score: arranged, part, options, warnings, walkdowns, transposition: shift, [walkdownScan]: context };
}

// src/chord-builder-model.mjs
var fractionValue = (fraction) => fraction[0] / fraction[1];
var CHORD_DURATIONS = Object.freeze([
  ["whole", "Hele noot", [4, 1]],
  ["half", "Halve noot", [2, 1]],
  ["half-dot", "Gepuntueerde halve", [3, 1]],
  ["quarter", "Kwartnoot", [1, 1]],
  ["quarter-dot", "Gepuntueerde kwart", [3, 2]],
  ["eighth", "Achtste noot", [1, 2]],
  ["eighth-dot", "Gepuntueerde achtste", [3, 4]],
  ["sixteenth", "Zestiende noot", [1, 4]],
  ["sixteenth-dot", "Gepuntueerde zestiende", [3, 8]],
  ["thirty-second", "Twee\xEBndertigste noot", [1, 8]],
  ["quarter-triplet", "Kwartentriool", [2, 3]],
  ["eighth-triplet", "Achtstentriool", [1, 3]]
].map(([id, label, duration]) => Object.freeze({ id, label, duration: Object.freeze(duration), beats: fractionValue(duration) })));

// src/core/measure-rhythm.ts
var number = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 3 });

// src/composition-model.mjs
function validateCompositionEdits(input) {
  const fail = () => {
    throw new Error("De compositiebewerking bevat ongeldige of te grote bronkoppelingen.");
  };
  const object2 = (item) => item !== null && typeof item === "object" && !Array.isArray(item);
  const integer4 = (item, max) => Number.isInteger(item) && item >= 0 && item <= max;
  const number2 = (item, max = 5e4) => Number.isFinite(item) && item >= 0 && item <= max;
  const array = (items, max, test) => Array.isArray(items) && items.length <= max && items.every(test);
  const fractionPair = (item) => Array.isArray(item) && item.length === 2 && integer4(item[0], Number.MAX_SAFE_INTEGER) && Number.isInteger(item[1]) && item[1] > 0 && item[1] <= 65536;
  let nodes = 0;
  function json(item, depth = 0) {
    if (++nodes > 2e6 || depth > 48) fail();
    if (item === null || item === void 0 || typeof item === "boolean") return;
    if (typeof item === "number") {
      if (!Number.isFinite(item)) fail();
      return;
    }
    if (typeof item === "string") {
      if (item.length > 1e6) fail();
      return;
    }
    if (Array.isArray(item)) {
      if (item.length > 1e5) fail();
      for (const value2 of item) json(value2, depth + 1);
      return;
    }
    if (!object2(item) || Object.keys(item).length > 1e3) fail();
    for (const [key2, value2] of Object.entries(item)) {
      if (key2.length > 1e3 || ["__proto__", "prototype", "constructor"].includes(key2)) fail();
      json(value2, depth + 1);
    }
  }
  function record(row, depth = 0) {
    if (depth > 32 || !object2(row) || row.kind !== "derived-composition" || row.outputVerified !== false || !object2(row.sourceIdentity)) fail();
    if (![null, void 0].includes(row.sourceIdentity.origin) && !object2(row.sourceIdentity.origin) || ![null, void 0].includes(row.sourceIdentity.recognition) && !object2(row.sourceIdentity.recognition)) fail();
    if (!array(row.sourceMeasureToEdited, 1500, (index) => index === null || integer4(index, 1499)) || !array(row.editedMeasureToSource, 1500, (index) => index === null || integer4(index, 1499))) fail();
    if (!row.sourceMeasureToEdited.length || !row.editedMeasureToSource.length) fail();
    for (const [index, mapped] of row.sourceMeasureToEdited.entries()) if (mapped !== null && row.editedMeasureToSource[mapped] !== index) fail();
    for (const [index, mapped] of row.editedMeasureToSource.entries()) if (mapped !== null && row.sourceMeasureToEdited[mapped] !== index) fail();
    if (!array(row.intervals, 1500, (span) => object2(span) && (span.sourceIndex === null || integer4(span.sourceIndex, 1499)) && integer4(span.editedIndex, 1499) && (span.sourceStart === null || number2(span.sourceStart)) && (span.sourceLength === null || number2(span.sourceLength, 256)) && number2(span.editedStart) && number2(span.editedLength, 256) && span.editedLength > 0 && fractionPair(span.editedStartFraction) && fractionPair(span.editedLengthFraction) && ["keep", "scale"].includes(span.strategy))) fail();
    const deleted = row.deleted;
    const archived = (entry, max) => object2(entry) && integer4(entry.sourceIndex, max) && object2(entry.event);
    if (!object2(deleted) || !array(deleted.measures, 1500, (entry) => object2(entry) && integer4(entry.sourceIndex, 1499) && object2(entry.measure)) || !array(deleted.parts, 128, (part) => object2(part) && typeof part.partId === "string" && part.partId.length <= 1e3 && array(part.notes, 9e4, (entry) => archived(entry, 89999)) && array(part.chords, 25e3, (entry) => archived(entry, 24999)) && (part.unpitchedNotes === void 0 || array(part.unpitchedNotes, 9e4, (entry) => archived(entry, 89999)))) || !array(deleted.tempoMap, 1e4, (entry) => archived(entry, 9999))) fail();
    if (row.previous !== void 0) record(row.previous, depth + 1);
  }
  json(input);
  record(input);
  if (JSON.stringify(input).length > 20 * 1024 * 1024) fail();
  return input;
}

// src/written-part.mjs
var intervals = Object.freeze({
  "b-flat": Object.freeze({ name: "Bes", diatonic: -1, semitones: -2 }),
  "e-flat": Object.freeze({ name: "Es", diatonic: -5, semitones: -9 }),
  "b-flat-low": Object.freeze({ name: "Bes \xB7 laag", diatonic: -8, semitones: -14 }),
  "e-flat-low": Object.freeze({ name: "Es \xB7 laag", diatonic: -12, semitones: -21 }),
  "e-flat-high": Object.freeze({ name: "Es \xB7 hoog", diatonic: 2, semitones: 3 }),
  a: Object.freeze({ name: "A", diatonic: -2, semitones: -3 }),
  f: Object.freeze({ name: "F", diatonic: -4, semitones: -7 }),
  g: Object.freeze({ name: "G", diatonic: -3, semitones: -5 })
});
var isWrittenTransposition = (value2) => Object.hasOwn(intervals, value2);
var writtenInterval = (value2) => isWrittenTransposition(value2) ? intervals[value2] : null;
var notationTranspositionForInterval = (diatonic, semitones) => Object.entries(intervals).find(([, interval]) => interval.diatonic === diatonic && interval.semitones === semitones)?.[0] ?? null;

// src/source-notation.mjs
var integer2 = (value2, min, max) => Number.isInteger(value2) && value2 >= min && value2 <= max;
var object = (value2) => value2 !== null && typeof value2 === "object" && !Array.isArray(value2);
var atSource = (row) => object(row) && integer2(row.measure, 0, 1499) && Number.isFinite(row.beat) && row.beat >= 0 && row.beat <= 256 && (!Object.hasOwn(row, "staff") || integer2(row.staff, 1, 128));
function validSourceNotation(value2) {
  return object(value2) && value2.version === 1 && ["concert", "source-octave", "written-preset"].includes(value2.display) && Object.keys(value2).every((key2) => ["version", "display", "transpositions", "clefOctaves"].includes(key2)) && Array.isArray(value2.transpositions) && value2.transpositions.length <= 5e3 && value2.transpositions.every((row) => atSource(row) && Object.keys(row).every((key2) => ["measure", "beat", "staff", "diatonic", "chromatic", "octaveChange"].includes(key2)) && integer2(row.chromatic, -48, 48) && integer2(row.octaveChange, -4, 4) && Math.abs(row.chromatic + 12 * row.octaveChange) <= 48 && (!Object.hasOwn(row, "diatonic") || integer2(row.diatonic, -35, 35))) && Array.isArray(value2.clefOctaves) && value2.clefOctaves.length <= 5e3 && value2.clefOctaves.every((row) => atSource(row) && Object.keys(row).every((key2) => ["measure", "beat", "staff", "octaveChange"].includes(key2)) && integer2(row.octaveChange, -4, 4));
}
function sourceWrittenPreset(metadata) {
  const rows2 = metadata?.transpositions, first = rows2?.[0];
  if (!first || first.measure !== 0 || first.beat !== 0 || metadata.clefOctaves.length) return null;
  const preset = declaredWrittenPreset(first);
  return preset && rows2.every((row) => declaredWrittenPreset(row) === preset) ? preset : null;
}
function declaredWrittenPreset(row) {
  if (!row || row.staff || !Number.isInteger(row.diatonic)) return null;
  return notationTranspositionForInterval(row.diatonic + 7 * row.octaveChange, row.chromatic + 12 * row.octaveChange);
}
function retainSourceNotation(part, metadata, warnings = [], { allowWrittenPreset = false } = {}) {
  if (!validSourceNotation(metadata)) throw Error("De brongegevens van de instrumentnotatie zijn ongeldig.");
  const source = structuredClone(metadata), rows2 = source.transpositions, first = rows2[0], amount = first ? first.chromatic + 12 * first.octaveChange : 0;
  const pureOctave = first && first.measure === 0 && first.beat === 0 && !first.staff && amount % 12 === 0 && Math.abs(amount) <= 24 && rows2.every((row) => !row.staff && row.chromatic === 0 && (row.diatonic ?? 0) === 0 && row.chromatic + 12 * row.octaveChange === amount) && !source.clefOctaves.some((row) => row.octaveChange !== 0) && part.notes.every((note) => note.midi - amount >= 0 && note.midi - amount <= 127 && (!note.expression?.grace || note.expression.grace.midi - amount >= 0 && note.expression.grace.midi - amount <= 127));
  const preset = allowWrittenPreset && part.composed && !part.percussion && ["G", "treble"].includes(part.clef) && (part.clefLine ?? 2) === 2 && part.notes.every((note) => (note.staff ?? 1) === 1 && !note.unpitched) ? sourceWrittenPreset(source) : null;
  source.display = preset ? "written-preset" : pureOctave ? "source-octave" : "concert";
  part.sourceNotation = source;
  part.writtenOctaveShift = pureOctave ? -amount : 0;
  if (preset) part.notationTransposition = preset;
  if (source.display === "concert" && (rows2.some((row) => row.chromatic + 12 * row.octaveChange !== 0) || source.clefOctaves.some((row) => row.octaveChange !== 0))) {
    const message = "De bron bevat een instrumenttranspositie of octaafaanduiding. Dit blad gebruikt concertnotatie met klinkende tonen; de oorspronkelijke notatiegegevens blijven bewaard.";
    if (typeof warnings.add === "function") warnings.add(message);
    else if (!warnings.includes(message)) warnings.push(message);
  }
  return part;
}

// src/staff-clefs.mjs
var MAX_STAVES = 32;
var MAX_CLEF_EDITS = 4096;
var EPS7 = 1e-7;
var MUSICXML_CLEF_SIGNS = Object.freeze(["G", "F", "C", "percussion", "TAB", "jianpu", "none"]);
var STAFF_CLEF_CHOICES = Object.freeze([
  Object.freeze(["treble", "G-sleutel"]),
  Object.freeze(["bass", "F-sleutel"]),
  Object.freeze(["alto", "C-sleutel \xB7 alt"]),
  Object.freeze(["tenor", "C-sleutel \xB7 tenor"])
]);
var authoredClefs = /* @__PURE__ */ new Map([
  ["treble", { sign: "G", line: 2 }],
  ["bass", { sign: "F", line: 4 }],
  ["alto", { sign: "C", line: 3 }],
  ["tenor", { sign: "C", line: 4 }]
]);
function validStaffClef(change, length) {
  return Boolean(change && Number.isInteger(change.staff) && change.staff >= 1 && change.staff <= MAX_STAVES && Number.isFinite(change.offset) && change.offset >= 0 && change.offset <= length + 1e-7 && MUSICXML_CLEF_SIGNS.includes(change.sign) && (change.line === void 0 || Number.isInteger(change.line) && change.line >= 1 && change.line <= 5) && (change.octaveChange === void 0 || Number.isInteger(change.octaveChange) && Math.abs(change.octaveChange) <= 8) && (change.hidden === void 0 || typeof change.hidden === "boolean"));
}
function staffCount(part, measures = part.measures ?? []) {
  let count2 = part.staves ?? 1;
  for (const note of part.notes ?? []) count2 = Math.max(count2, note.staff ?? 1);
  for (const bar of measures) for (const change of bar.staffClefs ?? []) count2 = Math.max(count2, change.staff);
  if (!Number.isInteger(count2) || count2 < 1 || count2 > MAX_STAVES) throw Error("Een partij ondersteunt maximaal 32 genummerde notenbalken.");
  return count2;
}
function clefMeasureIndex(measures, beat2) {
  if (!Number.isFinite(beat2) || beat2 < 0 || beat2 > 5e4) return -1;
  let left = 0, right = measures.length - 1;
  while (left <= right) {
    const middle = left + right >> 1, bar = measures[middle];
    if (beat2 < bar.start - EPS7) right = middle - 1;
    else if (beat2 >= bar.start + bar.length - EPS7) left = middle + 1;
    else return middle;
  }
  return -1;
}
function validStaffClefEdits(edits, part, measures, { requireOnGrid = true } = {}) {
  if (!Array.isArray(edits) || edits.length > MAX_CLEF_EDITS) return false;
  const staves = staffCount(part, measures), lastBeats = /* @__PURE__ */ new Map();
  for (const edit2 of edits) {
    if (!edit2 || !Number.isInteger(edit2.staff) || edit2.staff < 1 || edit2.staff > staves || !Number.isFinite(edit2.beat) || edit2.beat < 0 || edit2.beat > 5e4 || requireOnGrid && clefMeasureIndex(measures, edit2.beat) < 0 || edit2.clef !== null && !authoredClefs.has(edit2.clef) || edit2.beat <= (lastBeats.get(edit2.staff) ?? -Infinity) + EPS7) return false;
    lastBeats.set(edit2.staff, edit2.beat);
  }
  return true;
}

// src/sheet-sizes.mjs
var sheetSizeGroups = [
  ["notation", "Balken, noten en TAB", [
    ["staffHeight", "Hoogte van de notenbalk"],
    ["tabHeight", "Hoogte van de TAB-balk"],
    ["noteSize", "Noten en rusten", 150],
    ["tabNumberSize", "Fretcijfers"]
  ]],
  ["headings", "Titel en bladinformatie", [
    ["titleSize", "Titel op de eerste pagina"],
    ["subtitleSize", "Ondertitel"],
    ["headingSize", "Titel op volgende pagina\u2019s"],
    ["creditSize", "Artiest, tempo en bladinformatie"],
    ["formSize", "Vormschema, bijvoorbeeld AABA"]
  ]],
  ["harmony", "Akkoorden en grepen", [
    ["chordSize", "Akkoordnamen"],
    ["gripSize", "Grepen bij de akkoorden"],
    ["legendGripSize", "Grepen in het overzicht"],
    ["legendTitleSize", "Kop van het grepenoverzicht"]
  ]],
  ["markings", "Maatteksten en markeringen", [
    ["annotationSize", "Maatteksten, breaks en tempoaanwijzingen"],
    ["sectionLetterSize", "Sectieletters"],
    ["sectionSize", "Sectienamen"],
    ["variationSize", "Alternatieve eindes"],
    ["measureNumberSize", "Maatnummers"],
    ["techniqueSize", "Speeltechnieken"]
  ]],
  ["footer", "Onderaan de pagina", [
    ["pageNumberSize", "Paginanummer"],
    ["sourceTextSize", "Bronvermelding"]
  ]],
  ["base", "Basisgrootte en horizontale ruimte", [
    ["textSize", "Basisgrootte voor alle teksten", 160],
    ["staffWidth", "Horizontale ruimte voor muziekregels", 100]
  ]]
];
var sheetSizes = sheetSizeGroups.flatMap(([group3, , entries]) => entries.map(([name, label, max = 200]) => ({
  name,
  label,
  min: 10,
  max,
  group: group3,
  step: ["noteSize", "textSize", "staffWidth"].includes(name) ? 1 : 0.1
})));
var sizeByName = new Map(sheetSizes.map((size) => [size.name, size]));

// src/project-genre.mjs
var projectGenres = Object.freeze(["standaard", "akoestisch", "klassiek", "blues", "jazz", "rock"]);
var flatDegree = new RegExp("(?<!\\p{L})(?:bb|\u266D\u266D|\u{1D12B}|b|\u266D)(?=\\d|[IViv]+\\b)", "gu");
var spelledWord = new RegExp("\\b(Trompet\\s+in\\s+Bes)\\b|(?<![\\p{L}\\p{N}])(As|Bes|Ces|Des|Es|Fes|Ges)(?!\\p{L})", "giu");

// src/source-review-marks.mjs
var reviewStatuses = /* @__PURE__ */ new Set(["confirmed", "later"]);
var validIndex = (index) => Number.isInteger(index) && index >= 0 && index < 1500;
function validSourceReview(value2) {
  if (!value2 || typeof value2.key !== "string" || value2.key.length > 2e3 || !Array.isArray(value2.marks)) return false;
  return value2.marks.length <= 1500 && value2.marks.every((mark2) => mark2 && validIndex(mark2.measure) && reviewStatuses.has(mark2.status)) && new Set(value2.marks.map((mark2) => mark2.measure)).size === value2.marks.length;
}

// src/project.mjs
var finite2 = (value2, min, max) => Number.isFinite(value2) && value2 >= min && value2 <= max;
var text3 = (value2) => typeof value2 === "string" && value2.length <= 1e3;
var integer3 = (value2, min, max) => Number.isInteger(value2) && value2 >= min && value2 <= max;
var choice = (...values) => (value2) => values.includes(value2);
var flag = (value2) => typeof value2 === "boolean";
var beat = (value2) => finite2(value2, 0, 5e4);
var family = choice("auto", "open", "barre", "power", "shell");
var neck = (value2) => value2 === "auto" || integer3(value2, 1, 21);
var key = (value2) => typeof value2 === "string" && /^[A-G](?:[#♯]{1,2}|[b♭]{1,2})?$/.test(value2);
var sheetSizeFields = Object.fromEntries(sheetSizes.map(({ name, min, max, step }) => [
  name,
  (value2) => finite2(value2, min, max) && (step !== 1 || Number.isInteger(value2))
]));
function optional(row, field, test) {
  return !Object.hasOwn(row, field) || test(row[field]);
}
var rows = (limit, valid) => (value2) => Array.isArray(value2) && value2.length <= limit && value2.every((item) => isDataRecord(item) && valid(item));
var uniqueBy = (items, field) => new Set(items.map((item) => item[field])).size === items.length;
function settingsAreValid(settings, measureCount) {
  if (!isDataRecord(settings)) return false;
  const shape = {
    mode: choice("original", "melody", "accompaniment", "combined"),
    targetKey: key,
    tempo: (value2) => finite2(value2, 15, 1e3),
    capo: (value2) => integer3(value2, 0, 12),
    maxFret: (value2) => integer3(value2, 0, 24),
    family,
    neckPosition: neck,
    inversions: flag,
    tempoOverrides: (value2) => rows(64, (item) => integer3(item.measure, 1, measureCount) && finite2(item.bpm, 15, 1e3) && optional(item, "transition", choice("step", "linear")) && optional(item, "beforeBpm", (value3) => finite2(value3, 15, 1e3)) && (!Object.hasOwn(item, "beforeBpm") || item.transition === "linear"))(value2) && uniqueBy(value2, "measure"),
    tuning: (value2) => choice("source", "standard", "drop-d", "dadgad", "open-g")(value2) || Array.isArray(value2) && value2.length >= 1 && value2.length <= 12 && value2.every((note) => integer3(note, 0, 127)),
    clef: choice(...CLEFS, "G", "F", "C", "TAB"),
    clefLine: (value2) => integer3(value2, 1, 5),
    writtenOctaveShift: (value2) => integer3(value2, -24, 24) && value2 % 12 === 0,
    entryDrumPitch: (value2) => integer3(value2, 0, 127),
    notation: choice("both", "staff", "tab", "chords"),
    orientation: choice("portrait", "landscape"),
    paperSize: choice("a4", "letter"),
    printTheory: flag,
    chordPosition: choice("above", "above-tab"),
    chordLegend: flag,
    legendOrder: choice("appearance", "alphabetical"),
    showChords: flag,
    chordsOnChangeOnly: flag,
    chordsOnEveryMeasure: flag,
    chordsOnEverySystem: flag,
    chordsOnEveryPage: flag,
    chordGripDisplay: choice("none", "inline", "overview", "both"),
    chordGripPlacement: choice("above", "below"),
    fitPages: (value2) => integer3(value2, 0, 40),
    ...sheetSizeFields,
    sheetStyle: text3,
    title: text3,
    subtitle: text3,
    titleFont: choice("DM Sans", "Manrope", "Arial", "Georgia", "Times New Roman", "Consolas"),
    textFont: choice("DM Sans", "Manrope", "Arial", "Georgia", "Times New Roman", "Consolas"),
    chordFont: choice("DM Sans", "Manrope", "Arial", "Georgia", "Times New Roman", "Consolas"),
    measuresPerLine: (value2) => integer3(value2, 1, 32),
    rowsPerPage: (value2) => value2 === "auto" || integer3(value2, 1, 32),
    margin: (value2) => finite2(value2, 24, 100),
    systemGap: (value2) => finite2(value2, 7, 34),
    walkdownGenre: text3,
    annotations: rows(2e3, (item) => integer3(item.measure, 0, 1999) && text3(item.text)),
    sections: rows(2e3, (item) => integer3(item.measure, 0, 1999) && text3(item.text)),
    lineBreaks: (value2) => Array.isArray(value2) && value2.length < measureCount && value2.every((index) => integer3(index, 1, measureCount - 1)) && new Set(value2).size === value2.length,
    lineOverrides: (value2) => rows(2e3, (item) => integer3(item.startMeasure, 0, measureCount - 1) && integer3(item.count, 1, 32))(value2) && uniqueBy(value2, "startMeasure"),
    pageOverrides: (value2) => rows(2e3, (item) => integer3(item.page, 1, 2e3) && integer3(item.count, 1, 32))(value2) && uniqueBy(value2, "page"),
    chordRootOverrides: rows(5e3, (item) => beat(item.beat) && key(item.root)),
    noteOverrides: (value2) => rows(9e4, (item) => text3(item.id) && item.id.length > 0 && integer3(item.shift, -127, 127))(value2) && uniqueBy(value2, "id"),
    chordSymbolOverrides: (value2) => rows(25e3, (item) => text3(item.id) && item.id.length > 0 && typeof item.symbol === "string" && item.symbol.trim().length > 0 && item.symbol.length <= 60 && optional(item, "transposition", (value3) => integer3(value3, -6, 5)))(value2) && uniqueBy(value2, "id"),
    measureOverrides: (value2) => rows(measureCount, (item) => integer3(item.measure, 0, measureCount - 1) && optional(item, "beginBarline", choice("single", "double", "none")) && optional(item, "endBarline", choice("single", "double", "final", "none")) && optional(item, "breakMark", flag) && optional(item, "repeatStart", flag) && optional(item, "coda", flag) && optional(item, "toCoda", flag) && optional(item, "repeatEnd", (value3) => value3 === 0 || integer3(value3, 2, 16)) && optional(item, "volta", (value3) => Array.isArray(value3) && value3.length <= 16 && value3.every((pass) => integer3(pass, 1, 16)) && new Set(value3).size === value3.length) && optional(item, "endingText", validEndingText) && ["sectionLetter", "sectionName", "text"].every((field) => optional(item, field, (value3) => typeof value3 === "string" && value3.length <= 120)))(value2) && uniqueBy(value2, "measure"),
    harmonyOverrides: rows(5e3, (item) => beat(item.startBeat) && beat(item.endBeat) && item.startBeat <= item.endBeat && optional(item, "family", family) && optional(item, "inversions", flag) && optional(item, "neckPosition", neck) && optional(item, "inherit", (value2) => Array.isArray(value2) && value2.length <= 3 && new Set(value2).size === value2.length && value2.every((field) => preferenceFields.includes(field)))),
    harmonyContexts: validHarmonyContexts,
    sourceReview: validSourceReview,
    fingeringOverrides: (value2) => rows(5e3, (item) => beat(item.beat) && Array.isArray(item.fingers) && item.fingers.length === 6 && item.fingers.every((finger) => integer3(finger, 0, 4)))(value2) && uniqueBy(value2, "beat"),
    voicingOverrides: (value2) => rows(5e3, (item) => beat(item.beat) && Array.isArray(item.frets) && item.frets.length === 6 && item.frets.every((fret) => fret === null || integer3(fret, 0, 24)))(value2) && uniqueBy(value2, "beat"),
    expressionOverrides: (value2) => {
      try {
        validateNoteExpressionOverrides(value2);
        return true;
      } catch {
        return false;
      }
    },
    walkdownChoices: rows(5e3, (item) => text3(item.id) && choice("apply", "skip")(item.action) && optional(item, "variant", (value2) => value2 === null || text3(value2)) && optional(item, "texture", choice("notes", "chords", "combined"))),
    range: (value2) => value2 === null || isDataRecord(value2) && beat(value2.startBeat) && beat(value2.endBeat) && value2.startBeat < value2.endBeat
  };
  return Object.entries(shape).every(([field, test]) => optional(settings, field, test));
}
var count = (value2) => integer3(value2, 0, 1e5);
var practiceMode = choice("score", "metronome", "manual");
var attemptShape = {
  when: text3,
  partId: text3,
  mode: practiceMode,
  bpm: (value2) => finite2(value2, 3, 2e3),
  firstMeasure: (value2) => integer3(value2, 1, 2e3),
  lastMeasure: (value2) => integer3(value2, 1, 2e3),
  matched: count,
  uncertain: count,
  different: count,
  missed: count,
  extra: count,
  total: count,
  offsetMs: (value2) => value2 === null || finite2(value2, -1e3, 1e3),
  timingErrorMs: (value2) => value2 === null || finite2(value2, 0, 1e3),
  issues: rows(2e3, (item) => integer3(item.measure, 1, 2e3) && ["early", "late", "different", "missed"].every((field) => optional(item, field, count)))
};
var presetIsValid = (value2) => {
  try {
    playbackPreset(value2);
    return typeof value2 === "string";
  } catch {
    return false;
  }
};
function practiceIsValid(practice) {
  if (!isDataRecord(practice)) return false;
  const shape = {
    instrumentPreset: presetIsValid,
    mix: validPracticeMix,
    bpm: (value2) => finite2(value2, 15, 1e3),
    firstMeasure: (value2) => integer3(value2, 1, 2e3),
    lastMeasure: (value2) => integer3(value2, 1, 2e3),
    tempoPercent: (value2) => finite2(value2, 20, 200),
    countInBars: (value2) => integer3(value2, 0, 4),
    tempoLadder: isTempoLadder,
    metronomeNumerator: (value2) => integer3(value2, 1, 32),
    metronomeDenominator: choice(1, 2, 4, 8, 16, 32, 64),
    clickOffsetMs: (value2) => integer3(value2, CLICK_OFFSET_MS.min, CLICK_OFFSET_MS.max),
    instrumentProgram: (value2) => integer3(value2, 0, 127),
    loops: (value2) => value2 === null || Number.isSafeInteger(value2) && value2 >= 1,
    loopCountSet: flag,
    loopLocked: flag,
    followTempo: flag,
    latencyMs: (value2) => finite2(value2, -300, 400),
    manual: text3,
    mode: practiceMode,
    click: flag,
    backing: flag,
    tempoEdits: rows(64, (item) => integer3(item.measure, 1, 2e3) && finite2(item.bpm, 15, 1e3) && optional(item, "transition", choice("step", "linear"))),
    attempts: rows(100, (item) => text3(item.partId) && finite2(item.bpm, 3, 2e3) && ["matched", "uncertain", "different", "missed"].every((field) => count(item[field])) && Object.entries(attemptShape).every(([field, test]) => optional(item, field, test)))
  };
  return Object.entries(shape).every(([field, test]) => optional(practice, field, test));
}
function verifyScore(score, { archived = false } = {}) {
  validateScoreShape(score);
  if (!optional(score, "projectGenre", choice(...projectGenres))) throw Error("Kies een geldig projectgenre.");
  verifyMeasureMetadata(score.measures);
  if (Object.hasOwn(score, "noteCompositionEdits")) {
    const record = score.noteCompositionEdits;
    if (!isDataRecord(record) || record.version !== 1 || !text3(record.partId) || !isDataRecord(record.originalPart) || record.originalPart.id !== record.partId || !Array.isArray(record.originalPart.notes) || !Array.isArray(record.originalPart.chords) || !Array.isArray(record.operations) || record.operations.length > 200 || record.operations.some((row) => !isDataRecord(row) || !text3(row.type) || !integer3(row.notes, 0, 9e4) || !Array.isArray(row.measures) || row.measures.some((index) => !integer3(index, 0, 1499))) || JSON.stringify(record).length > 12e6) throw Error("Het archief van de nootbewerkingen is ongeldig.");
    verifyScore({ title: "Oorspronkelijke partij", tempo: score.tempo, measures: score.measures, parts: [record.originalPart] }, { archived: true });
    if (Object.hasOwn(record, "originalParts")) {
      if (!Array.isArray(record.originalParts) || record.originalParts.length > 127) throw Error("Het partijenarchief is ongeldig.");
      verifyScore({ title: "Oorspronkelijke partijen", tempo: score.tempo, measures: score.measures, parts: [record.originalPart, ...record.originalParts] }, { archived: true });
    }
  }
  if (Object.hasOwn(score, "compositionEdits")) validateCompositionEdits(score.compositionEdits);
  if (Object.hasOwn(score, "performanceOrder")) validatePerformanceOrder(score.performanceOrder, score.measures.length);
  for (const part of score.parts) {
    if (!optional(part, "program", (value2) => integer3(value2, 0, 127)) || !optional(part, "midiProgram", (value2) => integer3(value2, 0, 127)) || !optional(part, "channel", (value2) => integer3(value2, 0, 15)) || !optional(part, "percussion", flag) || !optional(part, "independent", flag) || !optional(part, "clef", choice(...CLEFS, "G", "F", "C", "TAB")) || !optional(part, "clefLine", (value2) => integer3(value2, 1, 5)) || !optional(part, "staves", (value2) => integer3(value2, 1, MAX_STAVES)) || !optional(part, "tuning", (value2) => Array.isArray(value2) && value2.length >= 1 && value2.length <= 12 && value2.every((n) => integer3(n, 0, 127))) || !optional(part, "writtenOctaveShift", (v) => integer3(v, -24, 24) && v % 12 === 0) || !optional(part, "defaultDrumPitch", (v) => integer3(v, 0, 127)) || !optional(part, "sourceNotation", validSourceNotation)) throw Error("De instrumentgegevens van de partij zijn ongeldig.");
    if (!optional(part, "notationTransposition", isWrittenTransposition)) throw Error("De geschreven instrumenttranspositie is ongeldig.");
    if (part.notes.some((note) => !optional(note, "stem", choice("up", "down", "none", "double")))) throw Error("De compositie bevat een ongeldige stem of stokrichting.");
    if (part.measures != null) verifyMeasureMetadata(part.measures);
    if (!optional(part, "staffClefEdits", (edits) => validStaffClefEdits(edits, part, part.measures ?? score.measures, { requireOnGrid: !archived || Boolean(part.measures) }))) throw Error("De bewerkte sleutels van de partij zijn ongeldig.");
    if (Object.hasOwn(part, "performanceOrder")) validatePerformanceOrder(part.performanceOrder, (part.measures ?? score.measures).length);
    if (Object.hasOwn(score, "performanceOrder") && part.measures && !part.independent && !Object.hasOwn(part, "performanceOrder")) validatePerformanceOrder(score.performanceOrder, part.measures.length);
    if (part.chords.some((chord) => !optional(chord, "strumming", validStrumming) || !optional(chord, "strummingMaterialized", flag) || !optional(chord, "authoredGrip", (grip) => isDataRecord(grip) && text3(grip.symbol) && grip.symbol.length <= 1e3 && integer3(grip.capo, 0, 12) && Array.isArray(grip.tuning) && grip.tuning.length === 6 && grip.tuning.every((pitch2) => integer3(pitch2, 0, 127)) && Array.isArray(grip.frets) && grip.frets.length === 6 && grip.frets.some(Number.isInteger) && grip.frets.every((fret) => fret === null || integer3(fret, 0, 24 - grip.capo))))) throw new Error("De bron bevat ongeldige noten of akkoorden.");
    for (const note of part.notes) if (Object.hasOwn(note, "beams")) validateBeamMetadata(note.beams);
    for (const note of part.notes) validatePhraseData(note, (part.measures ?? score.measures).length);
    for (const note of part.notes) if (Object.hasOwn(note, "expression")) {
      validateNoteExpression(note.expression);
      noteExpressionBendTarget(note);
    }
  }
  return score;
}
function verifyMeasureMetadata(measures) {
  const error2 = () => new Error("De bron bevat een ongeldige maatindeling.");
  for (const bar of measures) {
    validateEndingText(bar);
    if (!optional(bar, "sourceMeasureIndex", (value2) => value2 === null || integer3(value2, 0, 1499)) || !optional(bar, "sourceSystem", (value2) => integer3(value2, 1, 1500)) || !optional(bar, "compositionInserted", flag)) throw error2();
    if (!optional(bar, "staffClefs", (changes) => Array.isArray(changes) && changes.length <= 256 && changes.every((change) => validStaffClef(change, bar.length)))) throw error2();
    validateFineOffset(bar);
  }
}
var projectValidation = { verifyScore, settingsAreValid, practiceIsValid };
function parseProject(bytes) {
  return readProjectBytes(bytes, projectValidation);
}
function projectRecord(score, partId, settings, practice, partStates, documents) {
  const used = new Set(score.parts.map((p) => p.sourceId).filter(Boolean));
  const kept = documents === void 0 ? void 0 : Object.fromEntries(Object.entries(documents).filter(([id]) => used.has(id)));
  return { kind: "guitarist-companion", version: 1, score, partId, settings, practice, ...partStates === void 0 ? {} : { partStates }, ...kept === void 0 ? {} : { documents: kept } };
}
function projectBytes(score, partId, settings, practice, partStates, documents) {
  return new TextEncoder().encode(JSON.stringify(projectRecord(score, partId, settings, practice, partStates, documents)));
}
function validateWorkspaceProject({ score, partId, settings, practice, partStates, documents }) {
  const { documents: kept, ...record } = projectRecord(score, partId, settings, practice, partStates, documents);
  const normalized = JSON.parse(JSON.stringify(record));
  if (kept !== void 0) normalized.documents = Object.fromEntries(Object.entries(kept).map(([id, document2]) => {
    if (!isDataRecord(document2)) return [id, document2];
    const { base64, ...metadata } = document2;
    return [id, { ...JSON.parse(JSON.stringify(metadata)), base64 }];
  }));
  return readProjectRecord(normalized, projectValidation);
}

// src/score-tonality.mjs
var majors = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
var minors = ["Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#", "G#", "D#", "A#"];
var compositionKeys = Object.freeze(["Cb", "C", "C#", "Db", "D", "Eb", "E", "F", "F#", "Gb", "G", "Ab", "A", "Bb", "B"]);
var signatureForPitch = (keys2) => Object.fromEntries(keys2.map((name, index) => [parseSpelledPitch(name).pitchClass, index - 7]));
var majorFifths = signatureForPitch(majors);
var minorFifths = signatureForPitch(minors);
var extendedRockKeys = ["G#", "D#", "A#"];
var rockScales = new Map(extendedRockKeys.map((key2) => [key2, scaleFamily(key2).notes]));
var rockAlterations = new Map([...rockScales].map(([key2, notes]) => [
  key2,
  Object.fromEntries(notes.map((tone) => [tone.letter, tone.pitchAlter]))
]));

// src/composition-operations.mjs
var natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
var letters2 = Object.keys(natural);
var labels = {
  transpose: "Transponeren",
  diatonic: "Diatonisch verplaatsen",
  enharmonic: "Enharmonisch herschrijven",
  "pitch-mirror": "Melodie spiegelen",
  "reverse-pitches": "Toonvolgorde omkeren",
  retrograde: "Passage achterstevoren",
  "set-duration": "Nootwaarde wijzigen",
  "scale-duration": "Nootwaarden schalen",
  dot: "Punt toevoegen",
  undot: "Punt verwijderen",
  shift: "Noten verschuiven",
  quantize: "Ritme uitlijnen",
  split: "Noten splitsen",
  join: "Noten samenvoegen",
  tie: "Overbinden",
  untie: "Overbinding verwijderen",
  slur: "Fraseboog toevoegen",
  unslur: "Fraseboog verwijderen",
  beam: "Waardestrepen verbinden",
  unbeam: "Waardestrepen losmaken",
  "reset-beams": "Waardestrepen automatisch",
  stem: "Stokrichting wijzigen",
  voice: "Stem wijzigen",
  tuplet: "Antimetrische figuur maken",
  "remove-tuplet": "Antimetrische figuur opheffen",
  "delete-notes": "Noten in rusten veranderen",
  "clear-range": "Passage in rusten veranderen",
  "insert-note": "Noot invoegen",
  "duplicate-notes": "Noten kopi\xEBren",
  "add-interval": "Interval toevoegen"
};
labels["set-note-pitch"] = "Noot en snaarpositie wijzigen";
labels["set-staff-clef"] = "Sleutel plaatsen";
labels["paste-notes"] = "Noten plakken";
labels["clear-measures"] = "Maatinhoud gewist";
var COMPOSITION_OPERATION_TYPES = Object.freeze(Object.keys(labels));
var TONAL_COMPOSITION_OPERATIONS = Object.freeze(["transpose", "diatonic", "enharmonic", "pitch-mirror", "reverse-pitches", "add-interval"]);

// src/composition-tools.mjs
var tool = (id, label, icon, requires, command, options = {}) => Object.freeze({ id, label, icon, requires, action: "composition-tool:" + id, result: "score", ...options, command: Object.freeze(command) });
var action = (id, label, icon, requires, target, options = {}) => tool(id, label, icon, requires, { type: "action", action: target }, options);
var operation = (id, label, icon, edit2, options = {}) => tool(id, label, icon, "notes", { type: "operation", operation: Object.freeze(edit2) }, { supportedBy: "operations", ...options });
var toggle = (id, label, icon, field, value2, options = {}) => tool(id, label, icon, "notes", { type: "expression-toggle", field, value: value2 }, { supportedBy: "expression", result: "notation-and-storage", ...options });
var expression = (id, label, icon, patch, options = {}) => tool(id, label, icon, "notes", { type: "expression-set", patch: Object.freeze(patch) }, { supportedBy: "expression", result: "playback-dependent", ...options });
var dialog = (id, label, icon, kind, options = {}) => tool(id, label, icon, "notes", { type: "expression-dialog", kind }, { supportedBy: "expression", result: "notation-and-storage", ...options });
var group = (id, label, tools) => Object.freeze({ id, label, tools: Object.freeze(tools) });
var COMPOSITION_GROUPS = Object.freeze([
  group("composition", "Compositie", [
    action("cards", "Geselecteerde passage als akkoordkaarten bewerken", "chords", "range", "progression:cards", { quick: true }),
    action("insert-note", "Een noot of rust invoegen", "note-add", "range", "compose-insert-note", { quick: true }),
    action("insert-measure", "Maat invoegen na de selectie", "measure-add", "range", "compose-add-measure", { quick: true }),
    action("insert-measure-before", "Maat invoegen v\xF3\xF3r de selectie", "measure-insert-before", "range", "compose-add-measure-before"),
    action("duplicate-measures", "Geselecteerde maten met hun muziek kopi\xEBren", "duplicate", "range", "compose-duplicate-measures"),
    action("delete-measures", "Geselecteerde maten verwijderen", "measure-delete", "range", "compose-delete-measures"),
    action("clear-measure-content", "Maatinhoud wissen", "measure-clear", "range", "compose-clear-measure-content"),
    operation("delete-notes", "Geselecteerde noten vervangen door rusten", "rest", { type: "delete-notes", explicitRest: true }, { quick: true }),
    operation("duplicate-notes", "Geselecteerde noten achter de passage kopi\xEBren", "duplicate", { type: "duplicate-notes" }),
    action("select-notes", "Noten selecteren", "select", "none", "selection-mode:auto"),
    action("select-measures", "Maten selecteren", "parts", "none", "selection-mode:measures"),
    action("select-all", "Alle noten in de partij selecteren", "selection-all", "none", "composition-select-all-notes"),
    action("clear-selection", "Selectie wissen", "selection-clear", "none", "clear-selection")
  ]),
  group("pitch", "Toonhoogte", [
    operation("semitone-down", "Een halve toon lager", "pitch-down", { type: "transpose", semitones: -1 }, { quick: true }),
    operation("semitone-up", "Een halve toon hoger", "pitch-up", { type: "transpose", semitones: 1 }, { quick: true }),
    operation("diatonic-down", "Een toonladderstap lager", "diatonic-down", { type: "diatonic", steps: -1 }),
    operation("diatonic-up", "Een toonladderstap hoger", "diatonic-up", { type: "diatonic", steps: 1 }),
    operation("octave-down", "Een octaaf lager", "octave-down", { type: "transpose", semitones: -12 }),
    operation("octave-up", "Een octaaf hoger", "octave-up", { type: "transpose", semitones: 12 }, { quick: true }),
    action("transpose-custom", "Transponeren over een eigen interval", "transpose", "notes", "compose-transpose"),
    operation("sharp-spelling", "Enharmonisch schrijven met kruisen", "sharp", { type: "enharmonic", preference: "sharp" }),
    operation("flat-spelling", "Enharmonisch schrijven met mollen", "flat", { type: "enharmonic", preference: "flat" }),
    operation("cycle-spelling", "Enharmonische schrijfwijze wisselen", "enharmonic", { type: "enharmonic", preference: "cycle" }),
    operation("interval-third", "Een grote terts boven iedere noot toevoegen", "interval-up", { type: "add-interval", semitones: 4 }),
    operation("interval-fifth", "Een reine kwint boven iedere noot toevoegen", "build-chord", { type: "add-interval", semitones: 7 }),
    operation("mirror-pitches", "Melodie spiegelen rond de eerste toon", "mirror", { type: "pitch-mirror" }),
    operation("reverse-pitches", "Alleen de toonvolgorde omkeren", "reverse", { type: "reverse-pitches" }, { minNotes: 2 }),
    operation("retrograde", "Nootvolgorde en ritme achterstevoren zetten", "retrograde", { type: "retrograde" }, { minNotes: 2 })
  ]),
  group("rhythm", "Ritme", [
    action("duration-custom", "Nootwaarde instellen", "duration", "notes", "notes-duration", { quick: true }),
    operation("whole", "Hele noot", "duration-whole", { type: "set-duration", duration: 4 }),
    operation("half", "Halve noot", "duration-half", { type: "set-duration", duration: 2 }),
    operation("quarter", "Kwartnoot", "duration-quarter", { type: "set-duration", duration: 1 }),
    operation("eighth", "Achtste noot", "duration-eighth", { type: "set-duration", duration: 0.5 }),
    operation("sixteenth", "Zestiende noot", "duration-sixteenth", { type: "set-duration", duration: 0.25 }),
    operation("thirtysecond", "Twee\xEBndertigste noot", "duration-thirtysecond", { type: "set-duration", duration: 0.125 }),
    operation("dot", "Nootwaarde met een punt verlengen", "dot", { type: "dot" }, { quick: true }),
    operation("undot", "Een verlengingspunt verwijderen", "duration-quarter", { type: "undot" }),
    operation("duration-double", "Nootwaarden verdubbelen", "rhythm-double", { type: "scale-duration", factor: 2 }),
    operation("duration-halve", "Nootwaarden halveren", "rhythm-half", { type: "scale-duration", factor: 0.5 }),
    operation("triplet", "Drie noten in de tijd van twee", "tuplet", { type: "tuplet", actual: 3, normal: 2 }, { quick: true, minOnsets: 3, exactOnsets: 3, constraints: ["same-voice-and-staff", "one-measure", "same-duration", "consecutive-attacks"] }),
    action("tuplet-custom", "Eigen antimetrische figuur", "tuplet-custom", "notes", "compose-tuplet", { minOnsets: 2 }),
    operation("remove-tuplet", "Antimetrische figuur verwijderen", "tuplet-remove", { type: "remove-tuplet" }),
    operation("split-notes", "Noten in twee gebonden delen splitsen", "tie", { type: "split" }),
    operation("join-notes", "Aansluitende noten met dezelfde toon samenvoegen", "legato", { type: "join" }, { minNotes: 2, constraints: ["same-pitch", "same-voice", "consecutive"] }),
    operation("shift-earlier", "Een achtste noot eerder schuiven", "back", { type: "shift", beats: -0.5 }),
    operation("shift-later", "Een achtste noot later schuiven", "next", { type: "shift", beats: 0.5 }),
    operation("quantize-eighth", "Nootbeginnen op achtsten uitlijnen", "beam-auto", { type: "quantize", grid: 0.5, mode: "nearest" }),
    operation("quantize-sixteenth", "Nootbeginnen op zestienden uitlijnen", "beam-join", { type: "quantize", grid: 0.25, mode: "nearest" })
  ]),
  group("voices", "Stemmen en waardestrepen", [
    ...["1", "2", "3", "4"].map((voice) => operation("voice-" + voice, "Noten naar stem " + voice, "voice-" + voice, { type: "voice", voice }, { quick: voice === "1" || voice === "2" })),
    operation("stem-up", "Nootstokken omhoog", "stem-up", { type: "stem", direction: "up" }),
    operation("stem-down", "Nootstokken omlaag", "stem-down", { type: "stem", direction: "down" }),
    operation("stem-auto", "Automatische richting van nootstokken", "stem-auto", { type: "stem", direction: "auto" }),
    operation("stem-none", "Nootstokken verbergen", "duration-whole", { type: "stem", direction: "none" }),
    operation("beam", "Waardestrepen verbinden", "beam-join", { type: "beam" }, { quick: true, minOnsets: 2, constraints: ["same-voice-and-staff", "short-written-notes", "consecutive-attacks"] }),
    operation("unbeam", "Waardestrepen verbreken", "beam-break", { type: "unbeam" }),
    operation("reset-beams", "Automatische waardestrepen herstellen", "beam-auto", { type: "reset-beams" })
  ]),
  group("connections", "Verbindingen", [
    operation("tie", "Overbinding tussen dezelfde tonen", "tie", { type: "tie" }, { quick: true, minNotes: 2, constraints: ["matching-pitches", "same-voice-and-staff", "consecutive-attacks"] }),
    operation("untie", "Overbinding verwijderen", "untie", { type: "untie" }),
    operation("slur", "Fraseringsboog toevoegen", "slur", { type: "slur" }, { quick: true, minOnsets: 2, constraints: ["same-voice-and-staff"] }),
    operation("unslur", "Fraseringsboog verwijderen", "slur-remove", { type: "unslur" }),
    toggle("let-ring", "Noten laten uitklinken", "let-ring", "articulations", "let-ring", { quick: true }),
    toggle("hammer-on", "Hammer-on", "hammer-on", "techniques", "hammer-on"),
    toggle("pull-off", "Pull-off", "pull-off", "techniques", "pull-off")
  ]),
  group("articulation", "Articulatie", [
    ...[["accent", "Accent", "accent"], ["marcato", "Sterk accent / marcato", "marcato"], ["staccato", "Kort spelen / staccato", "staccato"], ["staccatissimo", "Zeer kort spelen / staccatissimo", "staccatissimo"], ["tenuto", "Volle geschreven duur / tenuto", "tenuto"], ["portato", "Gedragen en los / portato", "portato"], ["spiccato", "Springende articulatie / spiccato", "spiccato"], ["fermata", "Fermate", "fermata"], ["breath", "Ademteken", "breath"], ["caesura", "Korte onderbreking / cesuur", "caesura"], ["stress", "Nadruk", "stress"], ["unstress", "Zonder nadruk", "unstress"], ["scoop", "Naar de noot toe glijden", "scoop"], ["plop", "Van boven naar de noot glijden", "plop"], ["doit", "Na de noot omhoog glijden", "doit"], ["falloff", "Na de noot omlaag glijden", "falloff"]].map(([value2, label, icon]) => toggle("articulation-" + value2, label, icon, "articulations", value2, { quick: ["accent", "staccato", "tenuto"].includes(value2) })),
    expression("articulation-clear", "Articulatietekens verwijderen", "articulation-clear", { articulations: null })
  ]),
  group("dynamics", "Dynamiek", [
    action("dynamic", "Dynamiek kiezen", "dynamic", "notes", "notes-dynamic", { quick: true }),
    ...["pppp", "ppp", "pp", "p", "mp", "mf", "f", "ff", "fff", "ffff", "sf", "sfz", "sfp", "sfpp", "fp", "rf", "rfz", "sffz", "fz", "sfzp"].map((dynamic) => expression("dynamic-" + dynamic, "Dynamiek " + dynamic, "dynamic-" + dynamic, { dynamic })),
    dialog("crescendo", "Geleidelijk sterker spelen", "crescendo", "hairpin", { quick: true, defaultValue: "crescendo" }),
    dialog("diminuendo", "Geleidelijk zachter spelen", "diminuendo", "hairpin", { quick: true, defaultValue: "diminuendo" }),
    toggle("fade-in", "Volume laten opkomen", "fade-in", "techniques", "fade-in"),
    toggle("fade-out", "Volume laten afnemen", "fade-out", "techniques", "fade-out"),
    toggle("volume-swell", "Volume laten opkomen en afnemen", "volume-swell", "techniques", "volume-swell"),
    expression("dynamic-clear", "Dynamiekteken en dynamiekboog verwijderen", "articulation-clear", { dynamic: null, hairpin: null })
  ]),
  group("ornaments", "Versieringen", [
    ...[["trill", "Triller", "trill"], ["turn", "Dubbelslag", "turn"], ["inverted-turn", "Omgekeerde dubbelslag", "inverted-turn"], ["delayed-turn", "Vertraagde dubbelslag", "delayed-turn"], ["mordent", "Mordent", "mordent"], ["inverted-mordent", "Omgekeerde mordent", "inverted-mordent"], ["shake", "Snelle versierende wisseling", "shake"], ["schleifer", "Glijdende voorslag", "schleifer"]].map(([value2, label, icon]) => toggle("ornament-" + value2, label, icon, "ornaments", value2, { quick: ["trill", "turn"].includes(value2) })),
    dialog("grace", "Voorslag instellen", "grace", "grace", { quick: true }),
    expression("ornament-clear", "Versieringen en voorslag verwijderen", "articulation-clear", { ornaments: null, grace: null })
  ]),
  group("string-techniques", "Snaartechniek", [
    toggle("arco", "Met de strijkstok (arco)", "arco", "techniques", "arco"),
    toggle("pizzicato", "Snaar tokkelen (pizzicato)", "pizzicato", "techniques", "pizzicato"),
    dialog("bend", "Snaarbuiging instellen", "bend", "bend", { quick: true }),
    dialog("whammy", "Tremolohendel instellen", "whammy", "whammy"),
    toggle("vibrato", "Vibrato met de linkerhand", "vibrato", "techniques", "vibrato", { quick: true }),
    toggle("wide-vibrato", "Breed vibrato", "wide-vibrato", "techniques", "wide-vibrato"),
    dialog("tremolo", "Tremolo-aanslag instellen", "tremolo", "tremolo", { quick: true }),
    toggle("tremolo-picking", "Snelle herhaalde aanslag / tremolo picking", "tremolo-picking", "techniques", "tremolo-picking"),
    toggle("release", "Gebogen snaar terug laten komen", "release", "techniques", "release"),
    ...[["shift-slide", "Slide met nieuwe aanslag", "slide"], ["legato-slide", "Slide zonder nieuwe aanslag", "legato-slide"], ["slide-in-above", "Van boven in de noot glijden", "slide-in-above"], ["slide-in-below", "Van onder in de noot glijden", "slide-in-below"], ["slide-out-up", "Na de noot omhoog glijden", "slide-out-up"], ["slide-out-down", "Na de noot omlaag glijden", "slide-out-down"]].map(([value2, label, icon]) => toggle(value2, label, icon, "techniques", value2)),
    toggle("feedback", "Feedback-aanduiding", "feedback", "techniques", "feedback")
  ]),
  group("attack", "Aanslag en dempen", [
    toggle("pick-down", "Neerwaartse plectrumaanslag", "pick-down", "techniques", "pick-down", { quick: true }),
    toggle("pick-up", "Opwaartse plectrumaanslag", "pick-up", "techniques", "pick-up"),
    toggle("fingerstyle", "Met de vingers aanslaan", "fingerstyle", "techniques", "fingerstyle"),
    action("fingering", "Vingerzetting instellen", "fingering", "notes", "notes-fingering"),
    toggle("palm-mute", "Met de handpalm dempen", "palm-mute", "techniques", "palm-mute", { quick: true }),
    toggle("muted", "Gedempt spelen", "muted", "techniques", "muted"),
    toggle("dead-note", "Dode noot", "dead-note", "techniques", "dead-note", { quick: true }),
    toggle("tap", "Tapping", "tap", "techniques", "tap"),
    toggle("slap", "Slap", "slap", "techniques", "slap"),
    toggle("pop", "Pop", "pop", "techniques", "pop"),
    toggle("dead-slap", "Gedempte slap", "dead-slap", "techniques", "dead-slap"),
    ...[["brush-down", "Akkoord neerwaarts strijken", "brush-down"], ["brush-up", "Akkoord opwaarts strijken", "brush-up"], ["arpeggio-down", "Akkoord neerwaarts uitspreiden", "arpeggio-down"], ["arpeggio-up", "Akkoord opwaarts uitspreiden", "arpeggio-up"], ["rasgueado", "Rasgueado", "rasgueado"], ["pick-scrape", "Met het plectrum over de snaar schrapen", "pick-scrape"]].map(([value2, label, icon]) => toggle(value2, label, icon, "techniques", value2))
  ]),
  group("harmonics", "Flageoletten", [
    ...[["natural-harmonic", "Natuurlijke flageolet", "natural-harmonic"], ["artificial-harmonic", "Kunstmatige flageolet", "artificial-harmonic"], ["pinch-harmonic", "Met plectrum en duim gemaakte flageolet", "pinch-harmonic"], ["tapped-harmonic", "Getapte flageolet", "tapped-harmonic"], ["semi-harmonic", "Half flageolet, half grondtoon", "semi-harmonic"]].map(([value2, label, icon], index) => toggle(value2, label, icon, "techniques", value2, { quick: index < 3 }))
  ]),
  group("measure", "Maat en aanwijzingen", [
    action("meter", "Maatsoort van de selectie", "meter", "range", "compose-meter", { quick: true }),
    action("key", "Toonsoort vanaf de geselecteerde maat", "key", "range", "compose-key", { quick: true }),
    action("staff-clef", "Sleutel per balk", "staff-clef", "none", "compose-staff-clef"),
    action("barline", "Maatstreep kiezen", "barline", "range", "compose-field:endBarline"),
    action("section-letter", "Sectieletter", "section", "range", "compose-field:sectionLetter"),
    action("section-name", "Sectienaam", "section-name", "range", "compose-field:sectionName"),
    action("measure-text", "Tekst bij de geselecteerde maat", "text", "range", "compose-field:text", { quick: true }),
    action("note-text", "Tekst boven geselecteerde noten", "text", "notes", "notes-text"),
    action("break", "Break bij de selectie", "break", "range", "compose-mark:breakMark")
  ]),
  group("form", "Vorm en herhaling", [
    action("repeat-start", "Herhaling openen", "repeat-start", "range", "compose-mark:repeatStart", { quick: true }),
    action("repeat-end", "Herhaling sluiten", "repeat-end", "range", "compose-mark:repeatEnd", { quick: true }),
    action("ending", "Alternatieve eindes instellen", "ending", "range", "compose-field:volta"),
    action("navigation", "Sprongen en afspeelroute instellen", "da-capo", "range", "compose-navigation", { quick: true }),
    action("coda", "Coda aangeven", "coda", "range", "compose-mark:coda"),
    action("to-coda", "Naar coda aangeven", "to-coda", "range", "compose-mark:toCoda")
  ]),
  group("tempo", "Tempo", [
    action("tempo-point", "Geschreven tempo instellen", "tempo", "range", "compose-tempo-point", { quick: true }),
    action("tempo-ramp", "Abrupte of geleidelijke tempo-overgang instellen", "tempo-ramp", "range", "compose-tempo-ramp", { quick: true }),
    action("metronome", "Metronoom in- of uitschakelen", "metronome", "none", "tempo-click", { quick: true, result: "practice-only" }),
    action("count-in", "Aantal maten vooraf aftellen instellen", "countin", "none", "compose-count-in", { result: "practice-only" }),
    action("tempo-percent", "Oefensnelheid instellen", "percent", "none", "compose-tempo-percent", { result: "practice-only" })
  ])
]);
var COMPOSITION_TOOLS = Object.freeze(COMPOSITION_GROUPS.flatMap((group3) => group3.tools));
var byId2 = new Map(COMPOSITION_TOOLS.map((tool2) => [tool2.id, tool2]));

// src/harmony-tools.mjs
var t = (id, label, icon, panel, requires = "none", extra = {}) => Object.freeze({ id, label, icon: "harmony-" + icon, panel, requires, ...extra });
var group2 = (id, label, tools) => Object.freeze({ id, label, tools: Object.freeze(tools) });
var HARMONY_GROUPS = Object.freeze([
  group2("build", "Bouwen", [
    t("construct", "Akkoord opbouwen", "construct", "construct", "root", { quick: true }),
    t("identify", "Geselecteerde klank onderzoeken", "quality", "identify", "notes", { quick: true }),
    t("degrees", "Akkoordtonen toevoegen of wijzigen", "add", "construct", "chords", { quick: true }),
    t("root", "Grondtoon en akkoordkwaliteit", "root", "construct", "root"),
    t("bass", "Een eigen bastoon kiezen", "bass", "construct", "chords"),
    t("omit", "Een akkoordtoon weglaten", "omit", "construct", "chords"),
    t("alter", "Een akkoordtoon verhogen of verlagen", "alter", "construct", "chords")
  ]),
  group2("grips", "Grepen", [
    t("family", "Open, barr\xE9, power of shell", "shell", "voicings", "chords", { quick: true }),
    t("position", "Een halsgebied kiezen", "position", "voicings", "chords", { quick: true }),
    t("inversions", "De bas binnen hetzelfde akkoord verplaatsen", "inversion", "voicings", "chords", { quick: true }),
    t("voicings", "Andere liggingen vergelijken", "voicing", "voicings", "chords"),
    t("drop2", "Drop 2 uit een gesloten vierstemmige ligging", "drop2", "voicings", "chords"),
    t("drop3", "Drop 3 uit een gesloten vierstemmige ligging", "drop3", "voicings", "chords"),
    t("refinger", "Dezelfde klinkende tonen op andere snaren", "refinger", "voicings", "notes"),
    t("manual", "Zelf een greep opbouwen", "grip", "voicings", "chords")
  ]),
  group2("connect", "Verbinden", [
    t("voicelead", "Grepen verbinden met minder beweging", "voicelead", "voicings", "pair", { quick: true }),
    t("walkdown", "Walkdown \xB7 dalende baslijn", "walkdown", "connections", "passage", { quick: true }),
    t("walkup", "Walkdown \xB7 stijgende variant", "walkup", "connections", "passage", { quick: true }),
    t("line-cliche", "E\xE9n stem laten bewegen in een akkoord", "line", "connections", "passage"),
    t("turnaround", "Een terugkeer naar het begin maken", "cadence", "connections", "passage"),
    t("target", "Een doeltoon benaderen", "target", "connections", "passage")
  ]),
  group2("material", "Toonmateriaal", [
    t("scales", "Toonladders op de hals onderzoeken", "scale", "scales", "none", { quick: true }),
    t("modes", "Modi afleiden en vergelijken", "mode", "scales", "none", { quick: true }),
    t("arpeggios", "De tonen van een akkoord na elkaar horen", "arpeggio", "scales", "none", { quick: true }),
    t("parallel", "Twee ladders vanaf dezelfde grondtoon vergelijken", "compare", "scales"),
    t("custom-scale", "Een eigen stapcyclus onderzoeken", "construct", "scales"),
    t("ear", "Tonen, akkoorden en karakteristieke verschillen horen", "ear", "scales")
  ]),
  group2("harmony", "Harmonie", [
    t("diatonic", "Akkoorden uit een toonladder afleiden", "diatonic", "harmony", "none", { quick: true }),
    t("substitute", "Alternatieve harmonie\xEBn onder dezelfde melodie", "substitute", "harmony", "chords", { quick: true }),
    t("transpose", "Een passage naar een andere toonhoogte", "transpose", "transpose", "passage", { quick: true }),
    t("function", "Akkoordgraden en mogelijke functies", "function", "harmony", "chords"),
    t("cadences", "Slotbewegingen in hun context onderzoeken", "cadence", "harmony", "pair"),
    t("modulation", "Gemeenschappelijke akkoorden tussen toonsoorten", "modulation", "harmony")
  ]),
  group2("compare", "Vergelijken", [
    t("compare", "Gitaar, bas en bovenstem apart vergelijken", "compare", "compare", "notes", { quick: true }),
    t("ensemble", "Gitaarbas en ensemblebas onderscheiden", "ensemble", "compare", "notes", { quick: true }),
    t("style", "Een speelstijl vanuit klank en bezetting kiezen", "style", "voicings", "chords", { quick: true }),
    t("explain", "De gekozen muziek stap voor stap begrijpen", "explain", "identify", "notes")
  ])
]);
var HARMONY_TOOLS = Object.freeze(HARMONY_GROUPS.flatMap((g) => g.tools));

// src/transcriptions/baby-brown.json
var baby_brown_default = {
  title: "Baby Brown",
  composer: "Alex Hill",
  formText: "Intro \xB7 A-A vocal \xB7 A solo \xB7 Interlude \xB7 B",
  defaultNeckPosition: 5,
  sha256: "8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a",
  measures: [
    {
      number: 1,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 1.5,
      section: "Intro",
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab",
          estimated: true
        },
        {
          offset: 0.75,
          symbol: "Ab7",
          estimated: true
        }
      ]
    },
    {
      number: 2,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db",
          estimated: true
        }
      ]
    },
    {
      number: 3,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 74,
          spelling: {
            step: "D",
            alter: 0,
            octave: 5
          },
          accidental: "natural",
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab",
          estimated: true
        }
      ]
    },
    {
      number: 4,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 76,
          spelling: {
            step: "E",
            alter: 0,
            octave: 5
          },
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 77,
          spelling: {
            step: "F",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab7",
          estimated: true
        }
      ]
    },
    {
      number: 5,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        },
        {
          offset: 2,
          symbol: "Eb7",
          estimated: true
        }
      ]
    },
    {
      number: 6,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      repeatStart: true,
      section: "A",
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "C7",
          estimated: true
        }
      ]
    },
    {
      number: 7,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Fm"
        },
        {
          offset: 2,
          symbol: "Bb7",
          estimated: true
        }
      ]
    },
    {
      number: 8,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Eb7"
        }
      ]
    },
    {
      number: 9,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        }
      ]
    },
    {
      number: 10,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "Ab7",
          estimated: true
        }
      ]
    },
    {
      number: 11,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        }
      ]
    },
    {
      number: 12,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "Ab7",
          estimated: true
        }
      ]
    },
    {
      number: 13,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        },
        {
          offset: 2,
          symbol: "Eb7",
          estimated: true
        }
      ]
    },
    {
      number: 14,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "C7",
          estimated: true
        }
      ]
    },
    {
      number: 15,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Fm"
        },
        {
          offset: 2,
          symbol: "Bb",
          estimated: true
        }
      ]
    },
    {
      number: 16,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Eb7"
        }
      ]
    },
    {
      number: 17,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        }
      ]
    },
    {
      number: 18,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab7"
        }
      ]
    },
    {
      number: 19,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ebm7"
        }
      ]
    },
    {
      number: 20,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab7"
        }
      ]
    },
    {
      number: 21,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 22,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        }
      ]
    },
    {
      number: 23,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F7"
        }
      ]
    },
    {
      number: 24,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb7"
        }
      ]
    },
    {
      number: 25,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Eb7"
        }
      ]
    },
    {
      number: 26,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "Ab7"
        }
      ]
    },
    {
      number: 27,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        }
      ]
    },
    {
      number: 28,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 66,
          spelling: {
            step: "G",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 66,
          spelling: {
            step: "G",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "Ab7"
        }
      ]
    },
    {
      number: 29,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        },
        {
          offset: 2,
          symbol: "Eb7",
          estimated: true
        }
      ]
    },
    {
      number: 30,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 2,
          symbol: "C7"
        }
      ]
    },
    {
      number: 31,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Fm"
        },
        {
          offset: 2,
          symbol: "Bb7",
          estimated: true
        }
      ]
    },
    {
      number: 32,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Eb7"
        }
      ]
    },
    {
      number: 33,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        }
      ]
    },
    {
      number: 34,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        }
      ]
    },
    {
      number: 35,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Db"
        },
        {
          offset: 1.5,
          symbol: "Bb7"
        }
      ]
    },
    {
      number: 36,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Ab"
        },
        {
          offset: 1.5,
          symbol: "Ab6",
          estimated: true
        },
        {
          offset: 3.5,
          symbol: "Ab",
          estimated: true
        }
      ]
    },
    {
      number: 37,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      repeatEnd: 2,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: []
    },
    {
      number: 38,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      section: "Interlude na solo",
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: []
    },
    {
      number: 39,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "D",
            alter: -1,
            octave: 5
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 74,
          spelling: {
            step: "D",
            alter: 0,
            octave: 5
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: []
    },
    {
      number: 40,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 75,
          spelling: {
            step: "E",
            alter: -1,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 76,
          spelling: {
            step: "E",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 77,
          spelling: {
            step: "F",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: []
    },
    {
      number: 41,
      page: 1,
      key: "Ab",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 68,
          spelling: {
            step: "A",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: []
    },
    {
      number: 42,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      section: "Interlude 2)",
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 1,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 43,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 71,
          spelling: {
            step: "B",
            alter: 0,
            octave: 4
          },
          accidental: "natural",
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 1,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        },
        {
          offset: 2,
          symbol: "G7"
        }
      ]
    },
    {
      number: 44,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "C",
            alter: 1,
            octave: 5
          },
          accidental: "sharp",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 74,
          spelling: {
            step: "D",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F6"
        }
      ]
    },
    {
      number: 45,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 46,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      section: "B)",
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 47,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 48,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 49,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        },
        {
          offset: 2,
          symbol: "C7",
          estimated: true
        }
      ]
    },
    {
      number: 50,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "A7"
        }
      ]
    },
    {
      number: 51,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Dm"
        },
        {
          offset: 2,
          symbol: "G7"
        }
      ]
    },
    {
      number: 52,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 53,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 54,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 55,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 56,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 57,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        },
        {
          offset: 2,
          symbol: "C7",
          estimated: true
        }
      ]
    },
    {
      number: 58,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "A7"
        }
      ]
    },
    {
      number: 59,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Dm"
        },
        {
          offset: 2,
          symbol: "G"
        }
      ]
    },
    {
      number: 60,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 61,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 62,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F7"
        }
      ]
    },
    {
      number: 63,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Cm7"
        }
      ]
    },
    {
      number: 64,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F7"
        }
      ]
    },
    {
      number: 65,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 66,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 67,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 66,
          spelling: {
            step: "F",
            alter: 1,
            octave: 4
          },
          accidental: "sharp",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "D7"
        }
      ]
    },
    {
      number: 68,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieStart: true,
          accidental: "flat",
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 63,
          spelling: {
            step: "E",
            alter: -1,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 64,
          spelling: {
            step: "E",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 69,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 64,
          spelling: {
            step: "E",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 70,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 71,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: null
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 72,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F7"
        }
      ]
    },
    {
      number: 73,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 67,
          spelling: {
            step: "G",
            alter: 0,
            octave: 4
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        },
        {
          offset: 2,
          symbol: "C7"
        }
      ]
    },
    {
      number: 74,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "A7"
        }
      ]
    },
    {
      number: 75,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Dm"
        },
        {
          offset: 2,
          symbol: "G7"
        }
      ]
    },
    {
      number: 76,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 77,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 78,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 1,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 79,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 70,
          spelling: {
            step: "B",
            alter: -1,
            octave: 4
          },
          beams: []
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 71,
          spelling: {
            step: "B",
            alter: 0,
            octave: 4
          },
          accidental: "natural",
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 1,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        },
        {
          offset: 2,
          symbol: "G7"
        }
      ]
    },
    {
      number: 80,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 72,
          spelling: {
            step: "C",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 73,
          spelling: {
            step: "C",
            alter: 1,
            octave: 5
          },
          accidental: "sharp",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 74,
          spelling: {
            step: "D",
            alter: 0,
            octave: 5
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 69,
          spelling: {
            step: "A",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "F6"
        }
      ]
    },
    {
      number: 81,
      page: 2,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 2.5,
      finalBarline: true,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: null
        },
        {
          offset: 2,
          duration: 0.5,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    }
  ]
};

// src/transcriptions/big-butter-and-egg-man.json
var big_butter_and_egg_man_default = {
  title: "Big butter and egg man",
  artist: "Louis Armstrong",
  composer: "Percy Venable",
  instrument: "guitar",
  sha256: "4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089",
  practiceTempo: 90,
  warnings: [
    "Melodie, ritme en maatindeling zijn gecontroleerd tegen deze exacte PDF. Het blad vermeldt geen tempo. Het oefentempo is ingesteld op 90 BPM.",
    "De gebruiker heeft de eindherhaling bij maat 32 bevestigd. Omdat een opening ontbreekt, is het herhalingsbegin bij maat 1 aangenomen. To Coda bij maat 28 gaat op de tweede en laatste passage naar de coda bij maat 33. Afspeelvolgorde: 1\u201332, 1\u201328, 33\u201336."
  ],
  measures: [
    {
      number: 1,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      repeatStart: true,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 2,
          duration: 2,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 2,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3,
          duration: 1,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 3,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 2,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 4,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 1,
          midi: 49,
          spelling: {
            step: "D",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          accidental: "natural",
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 5,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 2,
          duration: 2,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 6,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 51,
          spelling: {
            step: "E",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: []
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: []
    },
    {
      number: 7,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 4,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 8,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 48,
          spelling: {
            step: "C",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 9,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 1,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 10,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 2,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Abdim"
        }
      ]
    },
    {
      number: 11,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 1.5,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 12,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 2,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 13,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 54,
          spelling: {
            step: "G",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 14,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2,
          duration: 1.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 15,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 44,
          spelling: {
            step: "A",
            alter: -1,
            octave: 2
          },
          accidental: "flat",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 45,
          spelling: {
            step: "A",
            alter: 0,
            octave: 2
          },
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 48,
          spelling: {
            step: "C",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        },
        {
          offset: 2,
          symbol: "Abdim"
        }
      ]
    },
    {
      number: 16,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 48,
          spelling: {
            step: "C",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 1,
          midi: null
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Gm"
        },
        {
          offset: 2,
          symbol: "C7"
        }
      ]
    },
    {
      number: 17,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 3,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F7"
        }
      ]
    },
    {
      number: 18,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 1,
          duration: 2,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieStart: true
        },
        {
          offset: 3,
          duration: 1,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 19,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 2,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieStart: true,
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 20,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 3,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 3,
          duration: 0.5,
          midi: 49,
          spelling: {
            step: "D",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        }
      ],
      chords: []
    },
    {
      number: 21,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 3,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "D7"
        }
      ]
    },
    {
      number: 22,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 50,
          spelling: {
            step: "D",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 54,
          spelling: {
            step: "F",
            alter: 1,
            octave: 3
          },
          accidental: "sharp",
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 1.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          }
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 54,
          spelling: {
            step: "G",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 23,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 54,
          spelling: {
            step: "G",
            alter: -1,
            octave: 3
          },
          accidental: "flat",
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          accidental: "natural",
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3,
          duration: 1,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          tieStart: true,
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 24,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 2,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          }
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 25,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          }
        },
        {
          offset: 2,
          duration: 2,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    },
    {
      number: 26,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 52,
          spelling: {
            step: "E",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 3,
          duration: 1,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 27,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1,
          duration: 0.5,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          beams: [
            {
              number: 1,
              type: "continue"
            }
          ]
        },
        {
          offset: 1.5,
          duration: 0.5,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 2,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true,
          tieStart: true
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "G7"
        }
      ]
    },
    {
      number: 28,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      text: "To Coda",
      toCoda: true,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        },
        {
          offset: 2,
          duration: 1,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: []
    },
    {
      number: 29,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieStart: true,
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 2,
          duration: 0.6666666666666666,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          tuplet: {
            actual: 3,
            normal: 2
          },
          writtenDuration: 1,
          beams: []
        },
        {
          offset: 2.6666666666666665,
          duration: 0.6666666666666666,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          tuplet: {
            actual: 3,
            normal: 2
          },
          writtenDuration: 1,
          beams: []
        },
        {
          offset: 3.3333333333333335,
          duration: 0.6666666666666666,
          midi: 55,
          spelling: {
            step: "G",
            alter: 0,
            octave: 3
          },
          tuplet: {
            actual: 3,
            normal: 2
          },
          writtenDuration: 1,
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Gm7"
        }
      ]
    },
    {
      number: 30,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 1,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          beams: []
        },
        {
          offset: 1,
          duration: 1,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieStart: true,
          beams: []
        },
        {
          offset: 2,
          duration: 1,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          tieEnd: true,
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C7"
        }
      ]
    },
    {
      number: 31,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 4,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieStart: true
        }
      ],
      chords: []
    },
    {
      number: 32,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      repeatEnd: 2,
      events: [
        {
          offset: 0,
          duration: 4,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          tieEnd: true
        }
      ],
      chords: []
    },
    {
      number: 33,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      sectionName: "Coda",
      coda: true,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 57,
          spelling: {
            step: "A",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2,
          duration: 1.5,
          midi: 58,
          spelling: {
            step: "B",
            alter: -1,
            octave: 3
          }
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 59,
          spelling: {
            step: "B",
            alter: 0,
            octave: 3
          },
          accidental: "natural",
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 34,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 59,
          spelling: {
            step: "B",
            alter: 0,
            octave: 3
          },
          accidental: "natural",
          beams: []
        },
        {
          offset: 2,
          duration: 1.5,
          midi: 60,
          spelling: {
            step: "C",
            alter: 0,
            octave: 4
          }
        },
        {
          offset: 3.5,
          duration: 0.5,
          midi: 61,
          spelling: {
            step: "D",
            alter: -1,
            octave: 4
          },
          accidental: "flat",
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "C"
        }
      ]
    },
    {
      number: 35,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      events: [
        {
          offset: 0,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "begin"
            }
          ]
        },
        {
          offset: 0.5,
          duration: 0.5,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          beams: [
            {
              number: 1,
              type: "end"
            }
          ]
        },
        {
          offset: 1,
          duration: 1,
          midi: 61,
          spelling: {
            step: "D",
            alter: -1,
            octave: 4
          },
          accidental: "flat",
          beams: []
        },
        {
          offset: 2,
          duration: 1,
          midi: 62,
          spelling: {
            step: "D",
            alter: 0,
            octave: 4
          },
          accidental: "natural",
          beams: []
        },
        {
          offset: 3,
          duration: 1,
          midi: 64,
          spelling: {
            step: "E",
            alter: 0,
            octave: 4
          },
          beams: []
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "Bb"
        }
      ]
    },
    {
      number: 36,
      page: 1,
      key: "F",
      numerator: 4,
      denominator: 4,
      length: 4,
      finalBarline: true,
      events: [
        {
          offset: 0,
          duration: 2,
          midi: 65,
          spelling: {
            step: "F",
            alter: 0,
            octave: 4
          }
        },
        {
          offset: 2,
          duration: 0.5,
          midi: 53,
          spelling: {
            step: "F",
            alter: 0,
            octave: 3
          },
          beams: []
        },
        {
          offset: 2.5,
          duration: 0.5,
          midi: null
        },
        {
          offset: 3,
          duration: 1,
          midi: null
        }
      ],
      chords: [
        {
          offset: 0,
          symbol: "F"
        }
      ]
    }
  ]
};

// src/pdf-limits.mjs
var MAX_PDF_MB = 96;
var MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;
var MAX_EMBEDDED_SOURCE_BYTES = 20 * 1024 * 1024;
var MAX_SOURCE_REFERENCE_BYTES = 2 * MAX_PDF_BYTES;

// src/source-review.mjs
var reviewedPages = new Map([baby_brown_default, big_butter_and_egg_man_default].map((edition) => [edition.sha256, new Map(edition.measures.map((bar) => [String(bar.number), bar.page]))]));

// src/recognition-meter.mjs
var OPENING_METER_MEASURES = 8;
var epsilon3 = 1e-7;
function uncertainOpeningMeter(partOpenings, [numerator, denominator]) {
  if (partOpenings.some((opening) => opening.some((bar) => bar.declaredTime))) return [];
  const expected = numerator * 4 / denominator;
  return partOpenings.map((opening) => {
    const observed = opening.filter((bar) => !bar.implicit && bar.hasNotes);
    if (observed.length < 4 || observed.some((bar) => bar.used > expected + epsilon3)) return void 0;
    const short = observed.filter((bar) => bar.used < expected - epsilon3).length;
    if (short < observed.length * 0.75) return void 0;
    return {
      index: opening[0].index,
      reason: `De herkenner gaf aan het begin geen maatsoort. De meeste herkende openingsmaten vullen de voorlopige ${numerator}/${denominator} niet. Vergelijk maatsoort en ritme met de PDF.`
    };
  });
}

// src/verified-pdf.mjs
var editions = new Map([baby_brown_default, big_butter_and_egg_man_default].map((edition) => [edition.sha256, edition]));
var reviewedCopies = /* @__PURE__ */ new Map([
  ["3328cdb8d2e6d9dba59ee158d47271e18a56d8902c58d06cc40904cfaa4fda4b", baby_brown_default.sha256],
  ["61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2", big_butter_and_egg_man_default.sha256]
]);

// src/pdf-known-layouts.mjs
function printedPart({ id, name, label, firstPage, measureCounts, program, key: key2, library = false }) {
  const pages = Array.from({ length: measureCounts.length }, (_, index) => firstPage + index);
  return Object.freeze({
    id,
    name,
    label,
    pages: Object.freeze(pages),
    range: pages.length === 1 ? String(firstPage) : `${firstPage}-${pages.at(-1)}`,
    measureCounts: Object.freeze(measureCounts),
    writtenMeasures: measureCounts.reduce((total, count2) => total + count2, 0),
    program,
    key: key2,
    library
  });
}
var carnival = Object.freeze({
  title: "Il carnevale di Venezia",
  composer: "Niccol\xF2 Paganini",
  pageCount: 16,
  byteLength: 3355616,
  confidence: "verified",
  defaultPartId: "violin",
  nonMusicPages: Object.freeze([1, 4]),
  description: "Losse vioolpartij en twee versies van de pianobegeleiding.",
  parts: Object.freeze([
    printedPart({
      id: "violin",
      name: "Viool",
      label: "Viool \xB7 p. 5\u201316",
      firstPage: 5,
      measureCounts: [51, 37, 31, 21, 30, 23, 28, 34, 34, 26, 25, 27],
      program: 40,
      key: "A",
      library: true
    }),
    printedPart({
      id: "piano-2",
      name: "Piano",
      label: "Piano \xB7 B\u266D \xB7 p. 2",
      firstPage: 2,
      measureCounts: [27],
      program: 0,
      key: "Bb"
    }),
    printedPart({
      id: "piano-3",
      name: "Piano",
      label: "Piano \xB7 A \xB7 p. 3",
      firstPage: 3,
      measureCounts: [27],
      program: 0,
      key: "A"
    })
  ])
});
var melody = (title, measureCounts) => ({
  title,
  pageCount: measureCounts.length,
  defaultPartId: "melody",
  description: title,
  parts: [printedPart({ id: "melody", name: "Melodie", label: "Melodie", firstPage: 1, measureCounts, library: true })]
});
var baby = melody("Baby Brown", [41, 40]);
var bigButter = melody("Big Butter and Egg Man", [36]);

// src/audio-import-options.mjs
var AUDIO_EXTENSIONS = Object.freeze(["wav", "mp3", "flac", "m4a", "aac", "ogg", "opus"]);
var AUDIO_SAMPLE_RATE = 48e3;
var MAX_AUDIO_SECONDS = 20 * 60;
var MAX_AUDIO_BYTES = 160 * 1024 * 1024;
var MAX_AUDIO_PCM_BYTES = 44 + 4 * AUDIO_SAMPLE_RATE * MAX_AUDIO_SECONDS;
var AUDIO_DENOMINATORS = Object.freeze([2, 4, 8, 16]);
var AUDIO_PROFILES = Object.freeze(["mix", "rock", "orchestra", "solo-violin"]);

// src/core/audio-solo-rhythm.ts
var MIN_PERIOD = 0.2;
var MAX_PERIOD = 2.4;
var PERIOD_STEP = 0.026;
var PERIODS = Array.from(
  { length: Math.floor(Math.log(MAX_PERIOD / MIN_PERIOD) / PERIOD_STEP) + 1 },
  (_, index) => MIN_PERIOD * Math.exp(PERIOD_STEP * index)
);

// src/sources.mjs
var MAX_BYTES = 20 * 1024 * 1024;
var MAX_BARS2 = 1500;
var MAX_NOTES = 5e4;
var MAX_PARTS = 128;
var defaultMeter = [4, 4];
var chromatic = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
var keys = { "-7": "Cb", "-6": "Gb", "-5": "Db", "-4": "Ab", "-3": "Eb", "-2": "Bb", "-1": "F", 0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#" };
var minorKeys = { "-7": "Ab", "-6": "Eb", "-5": "Bb", "-4": "F", "-3": "C", "-2": "G", "-1": "D", 0: "A", 1: "E", 2: "B", 3: "F#", 4: "C#", 5: "G#", 6: "D#", 7: "A#" };
var decode = new TextDecoder();
var clean = (value2, max = 240) => String(value2 ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
var titleFrom = (name) => clean(String(name || "").replace(/\.[^./\\]+$/, "")) || "Ongetiteld";
var pitches = (value2) => Number.isInteger(value2) && value2 >= 0 && value2 <= 127;
var meterIsValid = (n, d) => Number.isInteger(n) && n > 0 && n <= 64 && [1, 2, 4, 8, 16, 32, 64].includes(d);
var tempoIsValid = (value2) => Number.isFinite(value2) && value2 >= 15 && value2 <= 1e3;
function newScore(name, format, title, tempo = 90) {
  return { title: clean(title) || titleFrom(name), key: "C", tempo, tempoMap: [{ beat: 0, bpm: tempo }], measures: [], parts: [], warnings: [], origin: { filename: name, format } };
}
function measure(output, start, length, [numerator, denominator], label, extras = {}) {
  if (output.length >= MAX_BARS2) throw new Error("Kies een fragment van maximaal 1.500 maten.");
  const next = { start, length, numerator, denominator, label: String(label ?? output.length + 1), ...extras };
  output.push(next);
  return next;
}
function rhythmicGrid(end, changes = []) {
  const output = [];
  let cursor = 0, meter = defaultMeter, changeIndex = 0;
  while (cursor < end - 1e-7) {
    while (changes[changeIndex]?.beat <= cursor + 1e-7) meter = changes[changeIndex++].meter;
    const next = Math.min(end, cursor + meter[0] * 4 / meter[1], changes[changeIndex]?.beat ?? Infinity);
    measure(output, cursor, next - cursor, meter);
    cursor = next;
  }
  return output;
}
function instrumentOf(name, program, percussion = false) {
  if (percussion || /\b(?:drums?|perc(?:ussion)?|slagwerk|batterie)\b/i.test(name)) return "drums";
  if (program >= 32 && program <= 39 || program !== 43 && /\b(?:bass|basgitaar)\b/i.test(name) && !/bass\s+(?:clarinet|trombone)/i.test(name)) return "bass";
  if (program >= 24 && program <= 31 || /guitar|gitaar|guitare|gitarre|guitarra/i.test(name)) return "guitar";
  return "other";
}
var children = (node, name) => node?.filter((child2) => Object.hasOwn(child2, name)).map((child2) => child2[name]) || [];
var child = (node, name) => children(node, name)[0];
var value = (node) => node?.filter((item) => "#text" in item).map((item) => String(item["#text"])).join("").trim() || "";
var textAt = (node, name) => value(child(node, name));
var numberAt = (node, name, fallback = 0) => textAt(node, name) === "" ? fallback : Number(textAt(node, name));
var attrs = (node) => node?.[":@"] || {};
var has = (node, name) => Boolean(child(node, name));
var xmlPitch = (node, key2) => {
  const step = textAt(node, `${key2}step`), octave = numberAt(node, `${key2}octave`, NaN), alter = numberAt(node, `${key2}alter`);
  return (octave + 1) * 12 + chromatic[step] + alter;
};
function standardNoteExpression(note, notations) {
  const expression2 = {}, articulations = [], ornaments = [], techniques2 = [];
  for (const marks of children(notations, "articulations")) for (const row of marks) {
    const type = Object.keys(row).find((key2) => key2 !== ":@"), mark2 = { "strong-accent": "marcato", "detached-legato": "portato", "breath-mark": "breath" }[type] ?? type;
    if (NOTE_ARTICULATIONS.includes(mark2)) articulations.push(mark2);
  }
  if (has(notations, "fermata")) articulations.push("fermata");
  for (const marks of children(notations, "ornaments")) for (const row of marks) {
    const type = Object.keys(row).find((key2) => key2 !== ":@"), mark2 = type === "trill-mark" ? "trill" : type;
    if (NOTE_ORNAMENTS.includes(mark2)) ornaments.push(mark2);
    if (type === "tremolo") {
      const strokes = Number(value(row.tremolo));
      if (Number.isInteger(strokes) && strokes >= 1 && strokes <= 5) expression2.tremolo = { strokes };
    }
  }
  const technical = children(notations, "technical").flat();
  const finger = textAt(technical, "fingering");
  if (["0", "1", "2", "3", "4", "5", "p", "i", "m", "a", "c", "T"].includes(finger)) expression2.fingering = finger;
  for (const row of technical) {
    if (row["other-technical"]) {
      const mark2 = value(row["other-technical"]);
      if (NOTE_TECHNIQUES.includes(mark2)) techniques2.push(mark2);
      if (mark2 === "let ring") articulations.push("let-ring");
    }
    if (row.harmonic) techniques2.push(has(row.harmonic, "artificial") ? "artificial-harmonic" : "natural-harmonic");
    if (row.tap) techniques2.push("tap");
    if (row["hammer-on"]) techniques2.push("hammer-on");
    if (row["pull-off"]) techniques2.push("pull-off");
    if (row["down-bow"]) techniques2.push("pick-down");
    if (row["up-bow"]) techniques2.push("pick-up");
  }
  const bends = children(technical, "bend");
  if (bends.length) {
    const semitones = numberAt(bends[0], "bend-alter", NaN), whammy = semitones < 0 || techniques2.includes("whammy");
    if (Number.isFinite(semitones) && Math.abs(semitones) <= 12) expression2[whammy ? "whammy" : "bend"] = { semitones, ...bends.some((bend) => has(bend, "release")) ? { release: true } : {} };
  }
  for (const [key2, marks] of Object.entries({ articulations, ornaments, techniques: techniques2 })) if (marks.length) expression2[key2] = [...new Set(marks)];
  validateNoteExpression(expression2);
  noteExpressionBendTarget({ ...note, expression: expression2 });
  return expression2;
}
function reconcileWrittenNoteExpression(note, metadata, notations) {
  const standard = standardNoteExpression(note, notations), result = structuredClone(metadata);
  const setArray = (key2, items) => {
    const wanted = new Set(items), unique2 = [...(metadata[key2] ?? []).filter((mark2) => wanted.delete(mark2)), ...wanted];
    if (unique2.length) result[key2] = unique2;
    else delete result[key2];
  };
  setArray("articulations", [...standard.articulations ?? [], ...(metadata.articulations ?? []).filter((mark2) => mark2 === "let-ring")]);
  setArray("ornaments", standard.ornaments ?? []);
  if (standard.fingering !== void 0) result.fingering = standard.fingering;
  else delete result.fingering;
  const marks = [...metadata.techniques ?? []], common = ["natural-harmonic", "artificial-harmonic", "pinch-harmonic", "tapped-harmonic", "semi-harmonic", "tap", "hammer-on", "pull-off", "pick-up", "pick-down", "tremolo", "tremolo-picking"];
  const preserved = marks.filter((mark2) => !common.includes(mark2)), written = standard.techniques ?? [];
  for (const mark2 of ["tap", "hammer-on", "pull-off", "pick-up", "pick-down"]) if (written.includes(mark2)) preserved.push(mark2);
  if (written.includes("natural-harmonic")) preserved.push("natural-harmonic");
  else if (written.includes("artificial-harmonic")) {
    const precise = marks.filter((mark2) => ["artificial-harmonic", "pinch-harmonic", "tapped-harmonic", "semi-harmonic"].includes(mark2));
    preserved.push(...precise.length ? precise : ["artificial-harmonic"]);
  }
  if (standard.tremolo) {
    const legacy = marks.filter((mark2) => ["tremolo", "tremolo-picking"].includes(mark2));
    preserved.push(...legacy);
    if (metadata.tremolo || !legacy.length || standard.tremolo.strokes !== 3) result.tremolo = standard.tremolo;
  } else delete result.tremolo;
  setArray("techniques", preserved);
  const bend = standard.bend ?? standard.whammy;
  if (!bend) {
    delete result.bend;
    delete result.whammy;
  } else if (!(metadata.bend && metadata.whammy)) {
    if (metadata.whammy) {
      result.whammy = bend;
      delete result.bend;
    } else if (standard.whammy) {
      result.whammy = bend;
      delete result.bend;
    } else {
      result.bend = bend;
      delete result.whammy;
    }
  }
  validateNoteExpression(result);
  noteExpressionBendTarget({ ...note, expression: result });
  return result;
}
function reconcileWrittenDirections(part, directions, grid, metadataState, warnings) {
  const rows2 = directions.map((row) => ({ ...row, at: grid[row.index].start + row.beat })).sort((a, b) => a.at - b.at), key2 = (beat2) => Math.round(beat2 * 1e7);
  const atBeat = /* @__PURE__ */ new Map(), notesAtBeat = /* @__PURE__ */ new Map(), pairsAtBeat = /* @__PURE__ */ new Map(), unresolved = /* @__PURE__ */ new Set(), open = /* @__PURE__ */ new Map(), selectionCache = /* @__PURE__ */ new Map();
  const compatible = (row, note) => (!row.staff || row.staff === note.staff) && (!row.voice || row.voice === String(note.voice ?? "1"));
  const eligible = (note) => {
    const state = metadataState.get(note);
    return !state?.present || state.valid;
  };
  const dynamicRecipients = new Set(part.notes.filter((note) => note.expression?.dynamic));
  for (const row of rows2) {
    if (!atBeat.has(key2(row.at))) atBeat.set(key2(row.at), []);
    atBeat.get(key2(row.at)).push(row);
  }
  for (const note of part.notes) {
    if (!notesAtBeat.has(key2(note.beat))) notesAtBeat.set(key2(note.beat), []);
    notesAtBeat.get(key2(note.beat)).push(note);
  }
  for (const row of rows2) for (const wedge of row.wedges) {
    if (!["crescendo", "diminuendo", "stop"].includes(wedge.type) || !Number.isInteger(wedge.number) || wedge.number < 1 || wedge.number > 16) continue;
    const id = `${row.staff ?? "*"}:${row.voice ?? "*"}:${wedge.number}`;
    if (wedge.type !== "stop") {
      if (open.has(id)) unresolved.add(key2(open.get(id).at));
      open.set(id, { ...row, kind: wedge.type });
      continue;
    }
    const start = open.get(id);
    if (!start) continue;
    open.delete(id);
    if (row.at <= start.at || row.at > grid.at(-1).start + grid.at(-1).length + 1e-7) {
      unresolved.add(key2(start.at));
      continue;
    }
    const dynamicRows = (atBeat.get(key2(row.at)) ?? []).filter((point) => point.dynamic && (!point.staff || !start.staff || point.staff === start.staff)), values = [...new Set(dynamicRows.map((point) => point.dynamic))];
    const pair = { ...start, end: row.at, beats: row.at - start.at, ...values.length === 1 ? { toDynamic: values[0] } : {} };
    if (!pairsAtBeat.has(key2(start.at))) pairsAtBeat.set(key2(start.at), []);
    pairsAtBeat.get(key2(start.at)).push(pair);
  }
  for (const row of open.values()) unresolved.add(key2(row.at));
  if (unresolved.size) warnings.add("Een onvolledige of dubbelzinnige dynamische wig is niet uit de extra metadata afgeleid; controleer de geschreven overgang.");
  for (const note of part.notes) {
    if (!eligible(note)) continue;
    const expression2 = { ...note.expression }, scope = `${key2(note.beat)}:${note.staff ?? 1}:${note.voice ?? "1"}`;
    let selection = selectionCache.get(scope);
    if (!selection) {
      const dynamicRows = (atBeat.get(key2(note.beat)) ?? []).filter((row) => row.dynamic && compatible(row, note)), values2 = [...new Set(dynamicRows.map((row) => row.dynamic))];
      const dynamicGroup = dynamicRows.length ? (notesAtBeat.get(key2(note.beat)) ?? []).filter((candidate) => eligible(candidate) && dynamicRows.some((row) => compatible(row, candidate))) : [];
      const choices2 = (pairsAtBeat.get(key2(note.beat)) ?? []).filter((pair) => compatible(pair, note));
      const group3 = choices2.length ? (notesAtBeat.get(key2(note.beat)) ?? []).filter((candidate) => eligible(candidate) && choices2.some((pair) => compatible(pair, candidate))) : [];
      selection = { values: values2, dynamicFirst: dynamicGroup[0], hasMarkedDynamics: dynamicGroup.some((candidate) => dynamicRecipients.has(candidate)), choices: choices2, hairpinFirst: group3[0], hasMarkedHairpins: group3.some((candidate) => candidate.expression?.hairpin) };
      selectionCache.set(scope, selection);
    }
    const { values, choices } = selection;
    if (values.length === 1 && (selection.hasMarkedDynamics ? dynamicRecipients.has(note) : selection.dynamicFirst === note)) expression2.dynamic = values[0];
    else if (values.length === 1) delete expression2.dynamic;
    else if (!values.length) delete expression2.dynamic;
    else warnings.add("Verschillende dynamische tekens staan op hetzelfde nootbegin; specifieke nootmetadata is behouden.");
    const mayAdd = selection.hasMarkedHairpins ? Boolean(expression2.hairpin) : selection.hairpinFirst === note;
    if (choices.length && mayAdd) {
      const selected = choices.length === 1 ? choices[0] : choices.filter((pair2) => expression2.hairpin && pair2.kind === expression2.hairpin.kind && Math.abs(pair2.beats - (expression2.hairpin.beats ?? note.duration)) < 1e-7);
      const pair = Array.isArray(selected) ? selected.length === 1 ? selected[0] : null : selected;
      if (pair) expression2.hairpin = { kind: pair.kind, ...expression2.hairpin?.beats !== void 0 || Math.abs(pair.beats - note.duration) > 1e-7 ? { beats: pair.beats } : {}, ...pair.toDynamic ? { toDynamic: pair.toDynamic } : {} };
      else warnings.add("Meerdere dynamische wiggen beginnen tegelijk; de specifieke nootmetadata is behouden.");
    } else if (!choices.length && !unresolved.has(key2(note.beat))) delete expression2.hairpin;
    if (Object.keys(expression2).length) {
      validateNoteExpression(expression2);
      note.expression = expression2;
    } else delete note.expression;
  }
}
async function xmlTree(input) {
  if (input.length > MAX_BYTES) throw new Error("Kies een kleiner MusicXML-bestand.");
  const text4 = input.replace(/<!DOCTYPE\s+[\w:-]+(?:\s+(?:PUBLIC|SYSTEM)\s+(?:"[^"<>]*"|'[^'<>]*')(?:\s+(?:"[^"<>]*"|'[^'<>]*'))?)?\s*>/gi, "");
  if (/<!DOCTYPE|<!ENTITY/i.test(text4)) throw new Error("Een MusicXML-bestand mag geen eigen documenttype of entiteiten defini\xEBren.");
  const { XMLParser: XMLParser2, XMLValidator: XMLValidator2 } = await Promise.resolve().then(() => (init_fxp(), fxp_exports));
  const valid = XMLValidator2.validate(text4);
  if (valid !== true) throw new Error(`MusicXML is ongeldig bij regel ${valid.err.line}.`);
  return new XMLParser2({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "", parseTagValue: false, processEntities: true }).parse(text4);
}
var qualityByKind = {
  major: "",
  minor: "m",
  augmented: "aug",
  diminished: "dim",
  dominant: "7",
  "major-seventh": "maj7",
  "minor-seventh": "m7",
  "diminished-seventh": "dim7",
  "augmented-seventh": "aug7",
  "half-diminished": "m7b5",
  "major-minor": "m(maj7)",
  "major-sixth": "6",
  "minor-sixth": "m6",
  "dominant-ninth": "9",
  "major-ninth": "maj9",
  "minor-ninth": "m9",
  "dominant-11th": "11",
  "major-11th": "maj11",
  "minor-11th": "m11",
  "dominant-13th": "13",
  "major-13th": "maj13",
  "minor-13th": "m13",
  "suspended-second": "sus2",
  "suspended-fourth": "sus4",
  power: "5",
  none: "N.C."
};
var accidental = (steps) => Number.isInteger(steps) && Math.abs(steps) <= 8 ? (steps < 0 ? "b" : "#").repeat(Math.abs(steps)) : "";
var chordShorthand = /^(?:[5679]|11|13)$/;
function harmonySymbol(node) {
  const starts = node?.map((item, i) => item.root || item.numeral || item.function ? i : -1).filter((i) => i >= 0) ?? [];
  if (starts.length > 1) return starts.map((start, i) => harmonySymbol(node.slice(start, starts[i + 1] ?? node.length))).filter(Boolean).join(" | ") || null;
  const kind = textAt(node, "kind");
  if (kind === "none") return "N.C.";
  const root = child(node, "root"), step = textAt(root, "root-step");
  const printed = clean(attrs(node.find((item) => item.kind)).text || "", 180);
  if (!Object.hasOwn(chromatic, step)) {
    const functional = clean(textAt(node, "function"), 180), numeral = textAt(child(node, "numeral"), "numeral-root");
    return functional || (numeral ? "[MusicXML:graad " + numeral + (printed ? " " + printed : "") + "]" : printed) || null;
  }
  const rootAlter = numberAt(root, "root-alter"), rootName = step + (Number.isInteger(rootAlter) && Math.abs(rootAlter) <= 8 ? accidental(rootAlter) : `{alter=${rootAlter}}`);
  const standardKind = Object.hasOwn(qualityByKind, kind), quality = standardKind ? qualityByKind[kind] : "";
  const bass = child(node, "bass"), bassStep = textAt(bass, "bass-step");
  const bassAlter = numberAt(bass, "bass-alter"), bassName = Object.hasOwn(chromatic, bassStep) ? "/" + bassStep + (Number.isInteger(bassAlter) && Math.abs(bassAlter) <= 8 ? accidental(bassAlter) : `{alter=${bassAlter}}`) : "";
  const edits = children(node, "degree").map((row) => ({ degree: numberAt(row, "degree-value", NaN), alter: numberAt(row, "degree-alter", NaN), type: textAt(row, "degree-type") }));
  const valid = edits.every((d) => Number.isInteger(d.degree) && d.degree >= 1 && d.degree <= 99 && Number.isInteger(d.alter) && Math.abs(d.alter) <= 8 && ["add", "alter", "subtract"].includes(d.type));
  if (!valid) return rootName + (printed || quality) + `{MusicXML:degree}` + bassName;
  const base = standardKind ? parseHarmonyChord("C" + quality) : null;
  const original = base?.status === "known" ? base.degrees.map((d) => ({ degree: d.degree, alter: d.alter })) : [];
  let formula = original.map((d) => ({ ...d }));
  const changed = /* @__PURE__ */ new Set(), tokens = [];
  for (const edit2 of edits) {
    const reference = original.find((d) => d.degree === edit2.degree)?.alter ?? ((edit2.degree - 1) % 7 === 6 ? -1 : 0);
    const alteration = edit2.alter + (edit2.type === "add" ? (edit2.degree - 1) % 7 === 6 ? -1 : 0 : reference);
    if (edit2.type === "subtract") {
      formula = formula.filter((d) => d.degree !== edit2.degree || d.alter !== alteration);
      tokens.push("no" + edit2.degree);
    } else if (edit2.type === "alter") {
      if (!changed.has(edit2.degree)) formula = formula.filter((d) => d.degree !== edit2.degree);
      changed.add(edit2.degree);
      formula.push({ degree: edit2.degree, alter: alteration });
      tokens.push(accidental(alteration) + edit2.degree);
    } else {
      formula.push({ degree: edit2.degree, alter: alteration });
      tokens.push("add" + accidental(alteration) + edit2.degree);
    }
  }
  formula = [...new Map(formula.map((d) => [d.degree + ":" + d.alter, d])).values()].sort((a, b) => a.degree - b.degree || a.alter - b.alter);
  const key2 = (rows2) => rows2.map((d) => d.degree + ":" + d.alter).sort().join("|");
  const candidate = rootName + printed + bassName, parsed = printed ? parseHarmonyChord(candidate) : null;
  if (printed && (kind === "other" && (!edits.length || parsed.status === "unknown") || parsed?.status === "ambiguous" && !edits.length || ["known", "ambiguous"].includes(parsed?.status) && key2(parsed.degrees) === key2(formula))) return candidate;
  if (!standardKind) return formula.length ? rootName + "[" + formula.map((d) => accidental(d.alter) + d.degree).join(",") + "]" + bassName : rootName + "[" + (printed || kind || "onbekend") + "]" + bassName;
  const symbol = rootName + quality + tokens.join("") + bassName, constructed = parseHarmonyChord(symbol);
  return constructed.status === "known" && key2(constructed.degrees) === key2(formula) ? symbol : formula.length ? rootName + "[" + formula.map((d) => accidental(d.alter) + d.degree).join(",") + "]" + bassName : rootName + "[MusicXML:leeg]" + bassName;
}
var measureDirections = { "section-letter": ["sectionLetter", "rehearsal"], "section-name": ["sectionName", "words"], section: ["section", "words"], text: ["text", "words"] };
function readNavigationSound(sound, details, words = "") {
  const data = attrs(sound), parsed = parseNavigationWords(words);
  for (const [attribute, field, idField] of [["coda", "coda", "codaId"], ["segno", "segno", "segnoId"], ["tocoda", "toCoda", "toCodaId"]]) {
    if (data[attribute]) {
      details[field] = true;
      details[idField] = clean(data[attribute], 160);
    }
  }
  if (data.fine && data.fine !== "no") details.fine = true;
  if (parsed) {
    details[parsed.kind] = parsed.mode;
    details.navigationText = clean(words);
  }
  const mode = parsed?.mode ?? (/\b(?:al|to)\s+fine\b/i.test(words) ? "fine" : /\b(?:al|to)\s+coda\b/i.test(words) ? "coda" : "end");
  if (data.dacapo === "yes") details.daCapo = mode;
  if (data.dalsegno) {
    details.dalSegno = mode;
    details.dalSegnoId = clean(data.dalsegno, 160);
  }
  if ((data.dacapo === "yes" || data.dalsegno) && words) details.navigationText = clean(words);
  if (details.fine && /^fine[.!]?$/i.test(words.trim())) details.fineText = clean(words);
  if (details.toCoda && words && !parsed) details.toCodaText = clean(words);
}
function readFinePosition(direction, sound, details, cursor, divisions) {
  const soundFine = attrs(sound).fine;
  if (!soundFine || soundFine === "no") return;
  const offset = has(sound?.sound, "offset") ? numberAt(sound.sound, "offset", NaN) : attrs(direction?.find((row) => Object.hasOwn(row, "offset"))).sound === "yes" ? numberAt(direction, "offset", NaN) : 0;
  const finePosition = cursor + offset / divisions;
  if (Number.isFinite(finePosition) && finePosition > 0) details.fineOffset = finePosition;
}
function readMeasureDirection(event, details, cursor, divisions) {
  if (/^gc-chord-(?:shorthand|symbol)-\d+$/.test(attrs(event).id)) return;
  const types = children(event.direction, "direction-type");
  const sound = event.direction.find((item) => item.sound);
  if (types.some((type) => has(type, "coda")) || attrs(sound).coda) details.coda = true;
  if (types.some((type) => has(type, "segno"))) details.segno = true;
  const words = types.map((type) => textAt(type, "words")).filter(Boolean).join(" ").trim();
  readNavigationSound(sound, details, words);
  readFinePosition(event.direction, sound, details, cursor, divisions);
  if (/^fine[.!]?$/i.test(words)) {
    details.fine = true;
    details.fineText = clean(words);
  }
  if (/^to\s+coda[.!]?$/i.test(words)) {
    details.toCoda = true;
    details.toCodaText = clean(words);
  }
  const kind = /^gc-(section-letter|section-name|section|text|break)-\d+$/.exec(attrs(event).id)?.[1];
  if (kind === "break") {
    if (types.some((type) => textAt(type, "words") === "Break")) details.breakMark = true;
    return;
  }
  const [field, tag] = measureDirections[kind] ?? ["section", "rehearsal"];
  const text4 = clean(types.map((type) => textAt(type, tag)).find(Boolean));
  if (text4) details[field] ??= text4;
}
function readChordShorthand(event) {
  const id = attrs(event).id;
  if (!/^gc-chord-(?:shorthand|symbol)-\d+$/.test(id)) return null;
  const symbol = textAt(child(event.direction, "direction-type"), "words");
  return /^gc-chord-symbol-/.test(id) ? clean(symbol, 1e3) || null : chordShorthand.test(symbol) ? symbol : null;
}
function recognizedMeasureIndexes(partEntries) {
  const sequences = partEntries.map((entry) => {
    let page = 0;
    return entry.part.filter((row) => row.measure).map((bar, index) => {
      if (index > 0 && bar.measure.some((event) => event.print && attrs(event)["new-page"] === "yes")) page++;
      return { bar, key: JSON.stringify([page, attrs(bar).number]) };
    });
  });
  const reference = [...sequences].sort((a, b) => b.length - a.length)[0] ?? [];
  if (sequences.every((rows2) => rows2.length === reference.length && rows2.every((row, index) => row.key === reference[index].key))) return null;
  const positions = /* @__PURE__ */ new Map();
  for (const [index, row] of reference.entries()) {
    if (positions.has(row.key) || attrs(row.bar).number === void 0) throw new Error("De herkende maatnummers zijn niet eenduidig uit te lijnen. Kies de gewenste partij of bronpagina\u2019s apart.");
    positions.set(row.key, index);
  }
  const indexes = /* @__PURE__ */ new Map();
  for (const rows2 of sequences) {
    let previous = -1;
    for (const row of rows2) {
      const index = positions.get(row.key);
      if (index === void 0 || index <= previous) throw new Error("Maatnummers komen niet overeen tussen de MusicXML-partijen. Exporteer de gewenste partij apart.");
      indexes.set(row.bar, index);
      previous = index;
    }
  }
  return indexes;
}
function recognitionMeasureIssue(bar, overflow) {
  const [event, ...others] = bar.measure.filter((row) => row.note);
  const rest = event?.note.find((row) => row.rest);
  if (!others.length && attrs(rest).measure === "yes" && numberAt(event.note, "duration", NaN) === 0)
    return "De herkenner leverde alleen een maatvullende rust zonder duur. Controleer de noten en akkoorden in het origineel.";
  if (overflow) return "De herkende noten duren samen langer dan de maat. Controleer het ritme in het origineel.";
}
var recognizedAlterations = { "flat-flat": -2, flat: -1, natural: 0, sharp: 1, "double-sharp": 2, "sharp-sharp": 2 };
function recognitionPitchConflict(data, pitch2) {
  const accidental2 = data.find((row) => row.accidental);
  if (!pitch2 || !accidental2) return false;
  const flags = attrs(accidental2);
  if (["cautionary", "editorial", "parentheses", "bracket"].some((key2) => flags[key2] === "yes")) return false;
  const kind = value(accidental2.accidental);
  const alter = numberAt(pitch2, "alter");
  return Object.hasOwn(recognizedAlterations, kind) && Number.isInteger(alter) && recognizedAlterations[kind] !== alter;
}
function collectRecognitionNoteIssues(issues, data, pitch2, note) {
  if (has(data, "cue")) return;
  if (recognitionPitchConflict(data, pitch2))
    issues.add("Voorteken en ingelezen toonhoogte spreken elkaar tegen. Vergelijk de noot met het origineel.");
  if (note.writtenDuration && !has(data, "time-modification") && Math.abs(note.writtenDuration - note.duration) > 1e-7)
    issues.add("Geschreven nootwaarde en ingelezen duur spreken elkaar tegen. Vergelijk het ritme met het origineel.");
}
function readNoteSlurs(notations, recognitionIssues) {
  const marks = (notations ?? []).filter((row) => row.slur && attrs(row).type !== "continue").map((row) => ({ number: Number(attrs(row).number ?? 1), type: attrs(row).type }));
  if (!recognitionIssues) return marks;
  const distinct = new Map(marks.filter(validSlurMark).map((mark2) => [`${mark2.number}:${mark2.type}`, mark2]));
  if (distinct.size !== marks.length) {
    recognitionIssues.add("De herkenner gaf een dubbele of ongeldige fraseboog. De noten zijn behouden. Vergelijk de boog met het origineel.");
  }
  return [...distinct.values()];
}
function markRecognitionMeasures(part, score, timeline, { aligned, singlePart }) {
  const grid = part.measures ?? score.measures;
  const missing = aligned && timeline.filter(Boolean).length < grid.length;
  if (!missing && !timeline.some((entry) => entry?.reviewReason)) return;
  const marked = grid.map((bar, index) => {
    const page = bar.sourcePage ? ` op bronpagina ${bar.sourcePage}` : "";
    const reviewReason = timeline[index]?.reviewReason ?? (missing && !timeline[index] ? `De herkenner mist maat ${bar.label} in partij ${part.name}${page}. Vergelijk deze plaats met de oorspronkelijke PDF; er zijn geen noten aangevuld.` : void 0);
    if (!reviewReason) return bar;
    if (!timeline[index]) score.warnings.push(reviewReason);
    return { ...bar, reviewRequired: true, reviewReason };
  });
  if (singlePart && !part.measures) score.measures = marked;
  else part.measures = marked;
}
function xmlTypeDefaults(type, percussion) {
  if (!type) return {};
  return {
    ...type.percussion === percussion ? { instrumentType: type.id } : {},
    ...type.tuning ? { tuning: [...type.tuning] } : {},
    ...type.writtenOctaveShift === void 0 ? {} : { writtenOctaveShift: 0 },
    ...type.percussion && type.id !== "drum-kit" ? { defaultDrumPitch: type.defaultDrumPitch } : {}
  };
}
function musicXmlPart(info, id, name, storedType, composed) {
  const scoreInstrument = child(info, "score-instrument"), midiInstrument = child(info, "midi-instrument");
  const encoded = numberAt(midiInstrument, "midi-program", 0) - 1;
  const encodedProgram = Number.isInteger(encoded) && encoded >= 0 && encoded <= 127 ? encoded : void 0;
  const channelPercussion = numberAt(midiInstrument, "midi-channel") === 10;
  const type = storedType ?? notationInstrumentFromMusicXml({
    instrumentName: textAt(scoreInstrument, "instrument-name"),
    partName: name,
    sound: textAt(scoreInstrument, "instrument-sound"),
    program: encodedProgram,
    percussion: channelPercussion
  });
  const percussion = channelPercussion || Boolean(type?.percussion), program = type?.program ?? encodedProgram;
  return {
    id,
    name,
    instrument: percussion ? "drums" : type?.instrument ?? instrumentOf(name, program),
    notes: [],
    chords: [],
    ...composed ? { composed: true } : {},
    ...program === void 0 ? {} : { program },
    ...xmlTypeDefaults(type, percussion),
    ...percussion ? { percussion: true, channel: 9 } : {}
  };
}
function musicXmlBars(partEntries, catalog, score, { recognizedPdf, recognizedScan, sourcePages, composedParts, storedTypes }) {
  const tempos = /* @__PURE__ */ new Map(), warnings = /* @__PURE__ */ new Set(), tempoReadings = [], barReadings = [], timelines = [];
  const expressionState = /* @__PURE__ */ new WeakMap();
  const alignedIndexes = recognizedPdf ? recognizedMeasureIndexes(partEntries) : null;
  if (alignedIndexes) warnings.add("De herkenner heeft niet in elke partij dezelfde maten gelezen. De behouden maten zijn op hun bronpagina en geschreven maatnummer uitgelijnd; ontbrekende noten zijn niet aangevuld. Controleer deze plaatsen aan de bron.");
  let noteCount = 0;
  for (const entry of partEntries) {
    const id = clean(attrs(entry).id, 160);
    if (!id || score.parts.some((part2) => part2.id === id)) throw new Error("Elke MusicXML-partij moet een eigen naamcode hebben.");
    const info = catalog.find((candidate) => attrs(candidate).id === id)?.["score-part"];
    const name = clean(textAt(info, "part-name")) || `Partij ${score.parts.length + 1}`;
    const part = musicXmlPart(info, id, name, storedTypes.get(id), composedParts.includes(id));
    const percussionKeys = /* @__PURE__ */ new Map();
    for (const row of info ?? []) if (row["midi-instrument"]) {
      const value2 = numberAt(row["midi-instrument"], "midi-unpitched", NaN) - 1;
      if (Number.isInteger(value2) && value2 >= 0 && value2 <= 127) percussionKeys.set(attrs(row).id, value2);
    }
    if (percussionKeys.size) {
      part.percussion = true;
      part.channel = 9;
      part.instrument = "drums";
    }
    score.parts.push(part);
    let meter = defaultMeter, divisions = 1, transposition = 0, activeVolta, activeEndingText, sourcePageIndex = 0, sourceSystem;
    const transposeByStaff = /* @__PURE__ */ new Map(), sourceNotation = { version: 1, display: "concert", transpositions: [], clefOctaves: [] };
    let writtenPresetEligible = true;
    const bars = entry.part.filter((row) => row.measure);
    const timeline = [], keyChanges = /* @__PURE__ */ new Map(), writtenDirections = [], staffClefs = /* @__PURE__ */ new Map(), opening = [];
    timelines.push({ part, timeline, keyChanges, writtenDirections, staffClefs, opening });
    if (bars.length > MAX_BARS2) throw new Error("Kies maximaal 1.500 MusicXML-maten.");
    for (const [localIndex, bar] of bars.entries()) {
      const index = alignedIndexes?.get(bar) ?? localIndex;
      const print = recognizedPdf ? bar.measure.find((event) => event.print) : void 0;
      const printFlags = attrs(print);
      if (printFlags["new-page"] === "yes" && localIndex > 0) sourcePageIndex++;
      if (printFlags["new-page"] === "yes" || localIndex === 0 && print && (printFlags["new-system"] === "yes" || child(print.print, "system-layout"))) sourceSystem = 1;
      else if (printFlags["new-system"] === "yes" && sourceSystem !== void 0) sourceSystem++;
      const notesBefore = part.notes.length, chordsBefore = part.chords.length, gracesBefore = part.graceNotes?.length || 0;
      let cursor = 0, used = 0, onset = 0, barMeter = meter, details = activeVolta ? { volta: activeVolta } : {};
      const writtenGraces = [], clefsInBar = /* @__PURE__ */ new Map();
      const noteIssues = recognizedScan ? /* @__PURE__ */ new Set() : null;
      if (recognizedPdf && Number.isInteger(sourcePages[sourcePageIndex])) {
        details.sourcePage = sourcePages[sourcePageIndex];
        if (sourceSystem !== void 0) details.sourceSystem = sourceSystem;
      }
      if (activeEndingText !== void 0) details.endingText = activeEndingText;
      for (const event of bar.measure) {
        if (event.attributes) {
          const data2 = event.attributes;
          divisions = numberAt(data2, "divisions", divisions);
          if (!Number.isFinite(divisions) || divisions <= 0) throw new Error("MusicXML bevat een ongeldige tijdsverdeling.");
          const time = child(data2, "time");
          if (time) {
            const n = numberAt(time, "beats"), d = numberAt(time, "beat-type");
            if (!meterIsValid(n, d)) throw new Error("Deze MusicXML-maatsoort kan niet betrouwbaar als enkelvoudige maat worden gelezen.");
            meter = [n, d];
            if (cursor === 0) barMeter = meter;
            else warnings.add("Een maatsoort wisselt binnen een maat. De notenposities zijn behouden.");
          }
          if (has(data2, "staves")) {
            const declared = numberAt(data2, "staves", NaN);
            if (!Number.isInteger(declared) || declared < 1 || declared > MAX_STAVES) throw Error("MusicXML bevat een ongeldig aantal notenbalken.");
            part.staves = Math.max(part.staves ?? 1, declared);
            if (declared > 1) writtenPresetEligible = false;
          }
          for (const row of data2.filter((row2) => row2.clef)) {
            const { clef } = row, attributes = attrs(row), staff3 = Number(attributes.number ?? 1), sign = textAt(clef, "sign");
            const change = {
              staff: staff3,
              offset: cursor,
              sign,
              ...has(clef, "line") ? { line: numberAt(clef, "line", NaN) } : {},
              ...has(clef, "clef-octave-change") ? { octaveChange: numberAt(clef, "clef-octave-change", NaN) } : {},
              ...attributes["print-object"] === "no" ? { hidden: true } : {}
            };
            if (!validStaffClef(change, Infinity)) throw Error("MusicXML bevat een ongeldige sleutel of notenbalk voor een sleutelwissel.");
            clefsInBar.set(`${staff3}:${cursor}`, change);
            if (sign !== "G" || (change.line ?? 2) !== 2 || staff3 !== 1) writtenPresetEligible = false;
            if (localIndex === 0 && staff3 === 1 && cursor === 0 && ["G", "F", "C", "TAB", "percussion"].includes(sign)) {
              part.clef = sign;
              if (change.line !== void 0) part.clefLine = change.line;
            }
            if (change.octaveChange !== void 0) sourceNotation.clefOctaves.push({ measure: index, beat: cursor, octaveChange: change.octaveChange, ...attributes.number !== void 0 ? { staff: staff3 } : {} });
          }
          for (const change of data2.filter((row) => row.transpose)) {
            const transpose = change.transpose;
            const amount = numberAt(transpose, "chromatic") + 12 * numberAt(transpose, "octave-change");
            if (!Number.isInteger(amount) || Math.abs(amount) > 48) throw new Error("MusicXML bevat een ongeldige instrumenttranspositie.");
            const staff3 = Number(attrs(change).number), diatonic = numberAt(transpose, "diatonic", NaN);
            sourceNotation.transpositions.push({ measure: index, beat: cursor, chromatic: numberAt(transpose, "chromatic"), octaveChange: numberAt(transpose, "octave-change"), ...Number.isInteger(diatonic) ? { diatonic } : {}, ...Number.isInteger(staff3) && staff3 > 0 ? { staff: staff3 } : {} });
            if (attrs(change).number) transposeByStaff.set(String(attrs(change).number), amount);
            else {
              transposition = amount;
              transposeByStaff.clear();
            }
          }
          const keyEntry = data2.find((row) => row.key);
          if (keyEntry) {
            const mode = textAt(keyEntry.key, "mode"), fifths = numberAt(keyEntry.key, "fifths", NaN);
            const written = (mode === "minor" ? minorKeys : keys)[fifths];
            if (written) {
              const offset = transposeByStaff.get(String(attrs(keyEntry).number || "1")) ?? transposition;
              const tonic = transposeChord(written, offset % 12, fifths < 0 || offset < 0);
              if (localIndex === 0 && cursor === 0) {
                part.key = tonic;
                if (mode) part.mode = mode;
                if (tonic !== written) part.writtenKey = written;
                if (score.parts.length === 1) {
                  score.key = tonic;
                  if (mode) score.mode = mode;
                }
              } else if (recognizedPdf) {
                if (score.parts.length === 1) {
                  details.key = tonic;
                  if (mode) details.mode = mode;
                }
              } else {
                keyChanges.set(index, { key: tonic, ...mode ? { mode } : {} });
                if (cursor > 1e-7) warnings.add("Een toonsoortwissel binnen een maat wordt aan het maatbegin getoond. De notentijden zijn behouden.");
              }
            }
          }
          const staff2 = child(data2, "staff-details");
          const tuning = staff2?.filter((row) => row["staff-tuning"]);
          if (tuning?.length && !part.tuning) {
            const sound = tuning.map((row) => ({ line: Number(attrs(row).line), midi: xmlPitch(row["staff-tuning"], "tuning-") })).sort((a, b) => a.line - b.line);
            if (sound.every((row) => pitches(row.midi))) part.tuning = sound.map((row) => row.midi);
          }
          const capo = numberAt(staff2, "capo", NaN);
          if (localIndex === 0 && Number.isInteger(capo) && capo >= 0 && capo <= 24) part.capo = capo;
        }
        if (event.backup || event.forward) {
          const duration2 = numberAt(event.backup || event.forward, "duration") / divisions;
          if (!Number.isFinite(duration2) || duration2 < 0) throw new Error("Een MusicXML-positie is ongeldig.");
          cursor += event.backup ? -duration2 : duration2;
          if (cursor < -1e-7) throw new Error("Een MusicXML-stem springt terug v\xF3\xF3r het maatbegin.");
          cursor = Math.max(0, cursor);
          used = Math.max(used, cursor);
        }
        if (event.direction || event.sound) {
          const sound = event.sound ? event : event.direction.find((item) => item.sound);
          const beat2 = cursor + numberAt(event.direction, "offset") / divisions;
          let bpm = Number(attrs(sound).tempo);
          if (!tempoIsValid(bpm)) {
            const metronome = child(child(event.direction, "direction-type"), "metronome");
            const unit = { whole: 4, half: 2, quarter: 1, eighth: 0.5, "16th": 0.25 }[textAt(metronome, "beat-unit")];
            const dots = children(metronome, "beat-unit-dot").length;
            bpm = numberAt(metronome, "per-minute") * unit * (2 - 2 ** -dots);
          }
          if (Number.isFinite(beat2) && tempoIsValid(bpm)) tempoReadings.push({ index, beat: beat2, bpm });
          if (event.direction && Number.isFinite(beat2) && beat2 >= 0) {
            const types = children(event.direction, "direction-type").flat(), dynamic = children(types, "dynamics").flat().map((row) => Object.keys(row).find((key2) => NOTE_DYNAMICS.includes(key2))).find(Boolean);
            const wedges = types.filter((row) => row.wedge).map((row) => ({ type: attrs(row).type, number: Number(attrs(row).number ?? 1) }));
            if (dynamic || wedges.length) writtenDirections.push({ index, beat: beat2, dynamic, wedges, staff: Number(textAt(event.direction, "staff")) || null, voice: textAt(event.direction, "voice") || null });
          }
          if (event.direction) readMeasureDirection(event, details, cursor, divisions);
          else {
            readNavigationSound(event, details);
            readFinePosition(null, event, details, cursor, divisions);
          }
        }
        const shorthand = event.direction && readChordShorthand(event);
        if (event.harmony || shorthand) {
          const node = event.harmony || event.direction;
          const written = shorthand || harmonySymbol(node);
          const staff2 = textAt(node, "staff") || "1";
          const offset = transposeByStaff.get(staff2) ?? transposition;
          const symbol = written && !/^N\.C\.$/.test(written) ? transposeChord(written, offset % 12, offset < 0 || /b/.test(part.key || "")) : written;
          const beat2 = cursor + numberAt(node, "offset") / divisions;
          if (symbol && Number.isFinite(beat2)) {
            if (++noteCount > MAX_NOTES) throw new Error("Gebruik een fragment met maximaal 50.000 noten en akkoorden.");
            part.chords.push({ beat: beat2, symbol, ...written === symbol ? {} : { writtenSymbol: written } });
          } else warnings.add("Sommige akkoordnamen konden niet eenduidig worden gelezen.");
        }
        if (event.barline) {
          if (has(event.barline, "coda")) details.coda = true;
          if (has(event.barline, "segno")) details.segno = true;
          const location = attrs(event).location || "right";
          const style = textAt(event.barline, "bar-style");
          if (location === "left" && style === "light-light") details.beginBarline = "double";
          if (location === "left" && (style === "none" || style === "regular")) details.beginBarline = style === "regular" ? "single" : "none";
          if (location === "right" && style === "light-light") details.doubleBarline = true;
          if (location === "right" && style === "light-heavy") details.finalBarline = true;
          if (location === "right" && (style === "none" || style === "regular")) details.endBarline = style === "regular" ? "single" : "none";
          for (const marker of event.barline) {
            if (marker.repeat) {
              if (attrs(marker).direction === "forward") details.repeatStart = true;
              if (attrs(marker).direction === "backward") {
                details.repeatEnd = Math.max(2, Math.min(16, Number(attrs(marker).times) || 2));
                if (["yes", "no"].includes(attrs(marker)["after-jump"])) details.repeatAfterJump = attrs(marker)["after-jump"] === "yes";
              }
            }
            if (marker.ending) {
              const kind = attrs(marker).type;
              if (kind === "start") {
                const numbers = String(attrs(marker).number || "").split(",").map(Number).filter((value2) => Number.isInteger(value2) && value2 > 0 && value2 <= 16);
                activeVolta = numbers.length ? numbers : void 0;
                if (activeVolta) details.volta = activeVolta;
                const label2 = marker.ending.filter((item) => "#text" in item).map((item) => String(item["#text"])).join("").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120);
                activeEndingText = label2 || (!numbers.length ? "" : void 0);
                if (activeEndingText !== void 0) details.endingText = activeEndingText;
              } else if (kind === "stop" || kind === "discontinue") {
                activeVolta = void 0;
                activeEndingText = void 0;
              }
            }
          }
        }
        if (!event.note) continue;
        const data = event.note, duration = numberAt(data, "duration") / divisions;
        if (!Number.isFinite(duration) || duration < 0) throw new Error("Een MusicXML-noot heeft een ongeldige duur.");
        if (has(data, "grace")) {
          const staff2 = textAt(data, "staff") || "1";
          const midi2 = xmlPitch(child(data, "pitch"), "") + (transposeByStaff.get(staff2) ?? transposition);
          if (pitches(midi2)) {
            if (++noteCount > MAX_NOTES) throw new Error("Gebruik een fragment met maximaal 50.000 noten en akkoorden.");
            (part.graceNotes ??= []).push({ beat: cursor, midi: midi2, type: textAt(data, "type"), staff: Number(staff2) || 1 });
            const grace = attrs(data.find((row) => Object.hasOwn(row, "grace")));
            writtenGraces.push({ beat: cursor, midi: midi2, staff: Number(staff2) || 1, voice: textAt(data, "voice") || "1", ...Number(grace["steal-time-following"]) > 0 ? { placement: "on" } : Number(grace["steal-time-previous"]) > 0 ? { placement: "before" } : {}, slash: grace.slash === "yes" });
          }
          warnings.add("Voorslagen zonder vaste tijd staan buiten de afspeeltijdlijn.");
          continue;
        }
        if (!has(data, "chord")) {
          onset = cursor;
          cursor += duration;
        }
        used = Math.max(used, cursor, onset + duration);
        if (has(data, "rest")) {
          if (duration > 0) {
            if (++noteCount > MAX_NOTES) throw Error("Gebruik een fragment met maximaal 50.000 noten, rusten en akkoorden.");
            const ratio = child(data, "time-modification");
            const actual2 = numberAt(ratio, "actual-notes"), normal2 = numberAt(ratio, "normal-notes");
            (details.sourceRests ??= []).push({
              offset: onset,
              duration,
              partId: part.id,
              staff: Number(textAt(data, "staff")) || 1,
              voice: textAt(data, "voice") || "1",
              ...actual2 > 0 && normal2 > 0 ? { tuplet: { actual: actual2, normal: normal2 } } : {}
            });
          }
          continue;
        }
        const pitch2 = child(data, "pitch"), unpitched = child(data, "unpitched");
        const staff = textAt(data, "staff") || "1";
        const instrumentId = attrs(data.find((row) => Object.hasOwn(row, "instrument"))).id;
        const drumKey = (instrumentId ? percussionKeys.get(instrumentId) : percussionKeys.size === 1 ? [...percussionKeys.values()][0] : void 0) ?? part.defaultDrumPitch;
        let midi = pitch2 ? xmlPitch(pitch2, "") + (transposeByStaff.get(staff) ?? transposition) : drumKey ?? xmlPitch(unpitched, "display-");
        if (Number.isFinite(midi) && !Number.isInteger(midi)) {
          midi = Math.round(midi);
          warnings.add("Een microtonale toon is afgerond naar de dichtstbijzijnde MIDI-noot.");
        }
        if (!pitches(midi) || duration <= 0) throw new Error("Een MusicXML-noot heeft een onleesbare toonhoogte of duur.");
        if (++noteCount > MAX_NOTES) throw new Error("Gebruik een fragment met maximaal 50.000 noten.");
        const note = { beat: onset, duration, midi, staff: Number(staff) || 1, voice: textAt(data, "voice") || "1", ...unpitched ? { unpitched: true, displayStep: textAt(unpitched, "display-step"), displayOctave: numberAt(unpitched, "display-octave", 5), ...drumKey === void 0 ? { percussionKeyUnknown: true } : {} } : {} };
        if (unpitched && drumKey === void 0) warnings.add("Ongestemde bronnoten zonder GM-toewijzing behouden hun geschreven positie. Kies de slagwerkklank v\xF3\xF3r afspelen of MIDI-export.");
        const stem = textAt(data, "stem");
        if (["up", "down", "none"].includes(stem)) note.stem = stem;
        const sourceTranspose = transposeByStaff.get(staff) ?? transposition, alter = numberAt(pitch2, "alter"), writtenOctave = numberAt(pitch2, "octave", NaN), writtenStep = textAt(pitch2, "step"), writtenAccidental = textAt(data, "accidental");
        const declaredInterval = writtenInterval(declaredWrittenPreset(sourceNotation.transpositions.at(-1)));
        if (pitch2 && part.composed && writtenPresetEligible && declaredInterval && Number.isInteger(alter) && Math.abs(alter) <= 2 && Object.hasOwn(chromatic, writtenStep) && Number.isInteger(writtenOctave)) {
          const moved = transposeSpelledPitch({ letter: writtenStep, alter, octave: writtenOctave }, declaredInterval);
          if (moved.midi === midi && Math.abs(moved.alter) <= 2) {
            note.spelling = { step: moved.letter, alter: moved.alter, octave: moved.octave };
            if (writtenAccidental) note.accidental = ["flat-flat", "flat", "natural", "sharp", "double-sharp"][moved.alter + 2];
          } else warnings.add("De bronspelling valt buiten de ondersteunde dubbele voortekens; de klinkende toon is behouden.");
        }
        if (pitch2 && sourceTranspose % 12 === 0 && Number.isInteger(alter) && alter >= -2 && alter <= 2 && Object.hasOwn(chromatic, writtenStep) && Number.isInteger(writtenOctave) && (alter !== 0 || writtenAccidental)) {
          const spelling = { step: writtenStep, alter, octave: writtenOctave + sourceTranspose / 12 };
          if ((spelling.octave + 1) * 12 + chromatic[spelling.step] + spelling.alter === midi) {
            note.spelling = spelling;
            if (["flat-flat", "flat", "natural", "sharp", "double-sharp"][alter + 2] === writtenAccidental) note.accidental = writtenAccidental;
          }
        }
        if (has(data, "cue")) note.playbackMuted = true;
        const beamRows = data.filter((row) => row.beam), writtenType = textAt(data, "type");
        if (beamRows.length || writtenType) {
          note.beams = validateBeamMetadata(beamRows.map((row) => ({ number: Number(attrs(row).number ?? 1), type: value(row.beam) })));
          const unit = { long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, "16th": 0.25, "32nd": 0.125, "64th": 0.0625, "128th": 0.03125, "256th": 0.015625, "512th": 78125e-7, "1024th": 390625e-8 }[writtenType];
          if (unit) note.writtenDuration = unit * (2 - 2 ** -children(data, "dot").length);
        }
        if (noteIssues) collectRecognitionNoteIssues(noteIssues, data, pitch2, note);
        const notations = child(data, "notations");
        const expressionRows = (notations ?? []).filter((row) => row["other-notation"] && value(row["other-notation"]).startsWith("guitarist-companion-expression:"));
        let validExpressionMetadata = false;
        if (expressionRows.length) {
          try {
            const raw = value(expressionRows[0]["other-notation"]).slice("guitarist-companion-expression:".length);
            if (expressionRows.length !== 1 || raw.length > 4096) throw Error("expression metadata size");
            const extra = JSON.parse(raw);
            if (!extra || Array.isArray(extra) || extra.version !== 1 || Object.keys(extra).some((key2) => !["version", "expression"].includes(key2))) throw Error("expression metadata shape");
            const expression2 = extra.expression && typeof extra.expression === "object" && !Array.isArray(extra.expression) ? { ...extra.expression } : extra.expression;
            if (expression2 && Object.hasOwn(expression2, "duration")) {
              delete expression2.duration;
              warnings.add("Een nootduur in extra expressie is overgeslagen; de geschreven MusicXML-duur is behouden.");
            }
            validateNoteExpression(expression2);
            noteExpressionBendTarget({ ...note, expression: expression2 });
            validExpressionMetadata = true;
            const written = reconcileWrittenNoteExpression(note, expression2, notations);
            if (Object.keys(written).length) note.expression = written;
          } catch {
            warnings.add("Extra nootexpressie is ongeldig en overgeslagen; de geschreven noten zijn behouden.");
          }
        } else {
          try {
            const expression2 = standardNoteExpression(note, notations);
            if (Object.keys(expression2).length) note.expression = expression2;
          } catch {
            warnings.add("Een standaardexpressieteken valt buiten het ondersteunde bereik; de bronnoot is behouden.");
          }
        }
        expressionState.set(note, { present: expressionRows.length > 0, valid: validExpressionMetadata });
        const slurs = readNoteSlurs(notations, noteIssues);
        if (slurs.length) note.slurs = slurs;
        const phraseRows = (notations ?? []).filter((row) => row["other-notation"] && value(row["other-notation"]).startsWith("guitarist-companion-phrase:"));
        if (phraseRows.length) {
          try {
            const raw = value(phraseRows[0]["other-notation"]).slice("guitarist-companion-phrase:".length);
            if (phraseRows.length !== 1 || raw.length > 512) throw new Error("phrase metadata size");
            const extra = JSON.parse(raw);
            if (!extra || Array.isArray(extra) || extra.version !== 1 || Object.keys(extra).some((key2) => !["version", "openTieStart", "repeatTieTo", "playbackMuted", "omitOnFinalPass"].includes(key2))) throw new Error("phrase metadata structure");
            validatePhraseData(extra);
            if (Object.hasOwn(extra, "openTieStart")) note.openTieStart = extra.openTieStart;
            if (Object.hasOwn(extra, "repeatTieTo")) note.repeatTieTo = extra.repeatTieTo;
            if (Object.hasOwn(extra, "playbackMuted")) note.playbackMuted = extra.playbackMuted;
            if (Object.hasOwn(extra, "omitOnFinalPass")) note.omitOnFinalPass = extra.omitOnFinalPass;
          } catch {
            warnings.add("Een extra open bindboog is ongeldig en is overgeslagen; de geschreven noten zijn behouden.");
          }
        }
        validatePhraseData(note);
        const tieMarks = [...data.filter((item) => item.tie), ...(notations || []).filter((item) => item.tied)];
        if (tieMarks.some((item) => ["start", "continue"].includes(attrs(item).type))) note.tieStart = true;
        if (tieMarks.some((item) => ["stop", "continue"].includes(attrs(item).type))) note.tieEnd = true;
        const technical = child(notations, "technical");
        const string = numberAt(technical, "string"), fret = numberAt(technical, "fret", NaN);
        if (Number.isInteger(string) && string >= 1 && string <= 12 && Number.isInteger(fret) && fret >= 0 && fret <= 36) {
          note.string = string;
          note.fret = fret;
        }
        if (has(technical, "hammer-on")) note.technique = "hammer-on";
        else if (has(technical, "pull-off")) note.technique = "pull-off";
        else if (has(notations, "slide")) note.technique = "slide";
        else if (has(technical, "harmonic")) note.technique = "harmonic";
        else if (has(technical, "bend")) note.technique = "bend";
        const actual = numberAt(child(data, "time-modification"), "actual-notes"), normal = numberAt(child(data, "time-modification"), "normal-notes");
        if (actual > 0 && normal > 0) note.tuplet = { actual, normal };
        const lyric = textAt(child(data, "lyric"), "text");
        if (lyric) note.lyric = clean(lyric);
        part.notes.push(note);
      }
      const meteredLength = barMeter[0] * 4 / barMeter[1];
      const implicit = attrs(bar).implicit === "yes" || attrs(bar).number === "0";
      const length = implicit && used > 0 ? used : Math.max(meteredLength, used);
      if (clefsInBar.size) staffClefs.set(index, [...clefsInBar.values()].sort((a, b) => a.offset - b.offset || a.staff - b.staff));
      if (details.fineOffset >= length - 1e-7) delete details.fineOffset;
      const label = attrs(bar).number, previous = barReadings[index];
      if (!previous) barReadings[index] = { length, meter: barMeter, label, details };
      else {
        if (previous.label !== label) throw new Error("Maatnummers komen niet overeen tussen de MusicXML-partijen. Exporteer de gewenste partij apart.");
        if (Math.abs(previous.length - length) > 1e-7) warnings.add("Sommige stemmen vullen een maat verschillend. De langste stem bepaalt de maatgrens; aanslagen en nootduren binnen de maat zijn behouden.");
        if (String(previous.meter) !== String(barMeter)) warnings.add("Partijen gebruiken verschillende maatsoorten. Het blad gebruikt de maatsoort van de eerste partij.");
        previous.length = Math.max(previous.length, length);
        const rests = [...previous.details.sourceRests ?? [], ...details.sourceRests ?? []];
        previous.details = { ...details, ...previous.details, ...rests.length ? { sourceRests: rests } : {} };
      }
      const overflow = used > meteredLength + 1e-7 && part.notes.length > notesBefore;
      if (overflow) warnings.add("Een maat bevat meer notentijd dan de maatsoort aangeeft. De bronduur is behouden.");
      const barIssue = recognizedScan ? recognitionMeasureIssue(bar, overflow) : void 0;
      const reviewReason = noteIssues && [barIssue, ...noteIssues].filter(Boolean).join(" ");
      if (recognizedPdf && localIndex < OPENING_METER_MEASURES) {
        opening.push({
          index,
          used,
          implicit,
          hasNotes: part.notes.length > notesBefore,
          declaredTime: bar.measure.some((event) => has(event.attributes, "time"))
        });
      }
      const graceGroups = Map.groupBy(writtenGraces, (grace) => `${grace.beat}:${grace.staff}:${grace.voice}`), noteGroups = Map.groupBy(part.notes.slice(notesBefore), (note) => `${note.beat}:${note.staff}:${note.voice}`);
      for (const [key2, notes] of noteGroups) {
        const graces = graceGroups.get(key2) ?? [];
        if (notes.length !== 1 || graces.length > 1) continue;
        const note = notes[0], state = expressionState.get(note);
        if (state?.present && !state.valid) continue;
        const expression2 = { ...note.expression };
        if (graces.length) {
          const { midi, placement, slash } = graces[0];
          const original = expression2.grace;
          expression2.grace = { midi, placement: placement ?? original?.placement ?? "before", ...slash === true || original?.slash !== void 0 ? { slash: slash ?? original.slash } : {} };
        } else delete expression2.grace;
        if (Object.keys(expression2).length) note.expression = expression2;
        else delete note.expression;
      }
      timeline[index] = { notesBefore, chordsBefore, gracesBefore, notesAfter: part.notes.length, chordsAfter: part.chords.length, gracesAfter: part.graceNotes?.length || 0, reviewReason };
    }
    if (sourceNotation.transpositions.length || sourceNotation.clefOctaves.length) retainSourceNotation(part, sourceNotation, warnings, { allowWrittenPreset: writtenPresetEligible });
  }
  let start = 0;
  for (const bar of barReadings) {
    measure(score.measures, start, bar.length, bar.meter, bar.label, bar.details);
    start += bar.length;
  }
  if (!recognizedPdf) {
    const bars = score.measures;
    const primaryKeys = timelines[0].keyChanges;
    const primarySignature = JSON.stringify([...primaryKeys]);
    score.measures = applyMeasureKeys(bars, primaryKeys);
    for (const { part, keyChanges } of timelines.slice(1)) {
      if ((part.key || keyChanges.size) && JSON.stringify([...keyChanges]) !== primarySignature) part.measures = applyMeasureKeys(bars, keyChanges);
    }
  }
  const openingIssues = recognizedPdf ? uncertainOpeningMeter(timelines.map(({ opening }) => opening), defaultMeter) : [];
  for (const [partIndex, { part, timeline, writtenDirections, staffClefs }] of timelines.entries()) {
    const issue = openingIssues[partIndex];
    if (issue) {
      const entry = timeline[issue.index];
      entry.reviewReason = [entry.reviewReason, issue.reason].filter(Boolean).join(" ");
    }
    if (recognizedScan) markRecognitionMeasures(part, score, timeline, { aligned: Boolean(alignedIndexes), singlePart: timelines.length === 1 });
    const simpleRecognizedClef = recognizedPdf && staffClefs.size === 1 && staffClefs.get(0)?.length === 1 && staffClefs.get(0).every((change) => change.staff === 1 && change.offset === 0 && change.sign === part.clef && !change.hidden && change.octaveChange === void 0 && (change.sign !== "TAB" || change.line === void 0));
    if (staffClefs.size && !simpleRecognizedClef) part.measures = (part.measures ?? score.measures).map((bar, index) => {
      const changes = staffClefs.get(index);
      return changes ? { ...bar, staffClefs: changes } : bar;
    });
    const count2 = staffCount(part);
    if (count2 > 1) part.staves = count2;
    else delete part.staves;
    for (const [index, slice] of timeline.entries()) {
      if (!slice) continue;
      const offset = score.measures[index].start;
      for (let note = slice.notesBefore; note < slice.notesAfter; note++) part.notes[note].beat += offset;
      for (let chord = slice.chordsBefore; chord < slice.chordsAfter; chord++) part.chords[chord].beat += offset;
      for (let grace = slice.gracesBefore; grace < slice.gracesAfter; grace++) part.graceNotes[grace].beat += offset;
    }
    part.chords = part.chords.filter((chord) => chord.beat >= 0);
    const unpitched = part.notes.filter((note) => note.unpitched);
    if (unpitched.length && part.instrument !== "drums") {
      if (unpitched.length === part.notes.length && !part.chords.length) part.instrument = "drums";
      else {
        part.unpitchedNotes = unpitched;
        part.notes = part.notes.filter((note) => !note.unpitched);
        warnings.add("Ongestemde tekens blijven als brongegevens bij hun partij en worden niet als gitaarnoten gespeeld.");
      }
    }
    part.notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
    part.chords.sort((a, b) => a.beat - b.beat);
    reconcileWrittenDirections(part, writtenDirections, score.measures, expressionState, warnings);
  }
  for (const entry of tempoReadings) {
    const beat2 = score.measures[entry.index].start + entry.beat;
    if (beat2 < 0) continue;
    if (!tempos.has(beat2)) tempos.set(beat2, entry.bpm);
    else if (tempos.get(beat2) !== entry.bpm) warnings.add("Partijen vermelden verschillende tempi. Het eerste tempo op elke positie is gebruikt.");
  }
  score.tempo = tempos.get(0) ?? score.tempo;
  score.tempoMap = [{ beat: 0, bpm: score.tempo }, ...[...tempos].filter(([beat2]) => beat2 > 0).sort(([a], [b]) => a - b).map(([beat2, bpm]) => ({ beat: beat2, bpm }))];
  score.warnings.push(...warnings);
  return score;
}
function storedMusicXmlTypes(identification, parts) {
  const fields2 = (child(identification, "miscellaneous") ?? []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-instrument-type");
  const known = new Set(parts.map((part) => clean(attrs(part).id, 160))), types = /* @__PURE__ */ new Map();
  for (const field of fields2.slice(0, MAX_PARTS)) {
    try {
      const raw = value(field["miscellaneous-field"]);
      if (raw.length > 1024) continue;
      const record = JSON.parse(raw), type = notationInstrument(record?.id);
      if (record?.version === 1 && known.has(record.partId) && type && !types.has(record.partId)) types.set(record.partId, type);
    } catch {
    }
  }
  return types;
}
async function parseMusicXml(text4, { name = "Partituur.musicxml", recognizedPdf = false, recognizedScan = recognizedPdf, sourcePages = [] } = {}) {
  const tree = await xmlTree(String(text4));
  const root = child(tree, "score-partwise");
  if (!root) throw new Error("Kies MusicXML in het score-partwise-formaat.");
  const score = newScore(name, "MusicXML", textAt(child(root, "work"), "work-title") || textAt(root, "movement-title"));
  const identification = child(root, "identification");
  const composer = identification?.find((row) => row.creator && attrs(row).type === "composer");
  const artist = identification?.find((row) => row.creator && attrs(row).type === "performer");
  if (composer) score.composer = clean(value(composer.creator));
  if (artist) score.artist = clean(value(artist.creator));
  const parts = root.filter((row) => row.part);
  if (!parts.length || parts.length > MAX_PARTS) throw new Error("MusicXML moet tussen 1 en 128 partijen bevatten.");
  const composedRows = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-composed-parts");
  let composedParts = [], badComposed = false;
  if (composedRows.length) try {
    const raw = value(composedRows[0]["miscellaneous-field"]);
    if (composedRows.length !== 1 || raw.length > 24e3) throw Error("composed size");
    const ids = JSON.parse(raw), known = new Set(parts.map((part) => clean(attrs(part).id, 160)));
    if (!Array.isArray(ids) || ids.length > MAX_PARTS || new Set(ids).size !== ids.length || ids.some((id) => typeof id !== "string" || !id.length || id.length > 160 || /[\u0000-\u001f\u007f]/.test(id) || !known.has(id))) throw Error("composed ids");
    composedParts = ids;
  } catch {
    badComposed = true;
  }
  const storedTypes = storedMusicXmlTypes(identification, parts);
  const result = musicXmlBars(parts, child(root, "part-list") || [], score, { recognizedPdf, recognizedScan, sourcePages, composedParts, storedTypes });
  const notationMetadata = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-source-notation");
  if (notationMetadata.length) {
    try {
      const raw = value(notationMetadata[0]["miscellaneous-field"]);
      if (notationMetadata.length !== 1 || raw.length > 2 * 1024 * 1024) throw Error("source notation size");
      const stored = JSON.parse(raw), part = result.parts.find((part2) => part2.id === stored.partId);
      if (!stored || Array.isArray(stored) || stored.version !== 1 || Object.keys(stored).some((key2) => !["version", "partId", "notation"].includes(key2)) || !part) throw Error("source notation target");
      const currentWrittenPreset = part.notationTransposition;
      retainSourceNotation(part, stored.notation, result.warnings, { allowWrittenPreset: Boolean(currentWrittenPreset && sourceWrittenPreset(stored.notation) === currentWrittenPreset) });
      if (currentWrittenPreset) {
        part.notationTransposition = currentWrittenPreset;
        part.writtenOctaveShift = 0;
        part.sourceNotation.display = "written-preset";
      }
    } catch {
      result.warnings.push("Extra bronnotatiegegevens zijn ongeldig en overgeslagen; de klinkende MusicXML-tonen zijn behouden.");
    }
  }
  if (badComposed) result.warnings.push("Extra compositiegegevens zijn ongeldig en overgeslagen; de geschreven muziek is behouden.");
  const tempoMetadata = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-tempo-map");
  if (tempoMetadata.length) {
    try {
      const raw = value(tempoMetadata[0]["miscellaneous-field"]);
      if (tempoMetadata.length !== 1 || raw.length > 1024 * 1024) throw Error("tempo metadata size");
      const extra = JSON.parse(raw);
      if (!extra || Array.isArray(extra) || extra.version !== 1 || Object.keys(extra).some((key2) => !["version", "tempo", "points"].includes(key2)) || !Number.isFinite(extra.tempo) || extra.tempo < 15 || extra.tempo > 1e3 || !Array.isArray(extra.points) || extra.points.length > 1e4 || extra.points.some((row) => !row || Object.keys(row).some((key2) => !["beat", "bpm", "transition", "beforeBpm"].includes(key2)) || !Number.isFinite(row.beat) || row.beat < 0 || row.beat > 5e4 || !Number.isFinite(row.bpm) || row.bpm < 15 || row.bpm > 1e3 || Object.hasOwn(row, "beforeBpm") && (!Number.isFinite(row.beforeBpm) || row.beforeBpm < 15 || row.beforeBpm > 1e3))) throw Error("tempo metadata shape");
      scoreTempoPoints({ tempo: extra.tempo, tempoMap: extra.points });
      result.tempo = extra.tempo;
      result.tempoMap = extra.points;
    } catch {
      result.warnings.push("Extra tempocurve is ongeldig en overgeslagen; de geschreven tempi zijn behouden.");
    }
  }
  const endingLabels = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-ending-labels");
  if (endingLabels.length) {
    try {
      const raw = value(endingLabels[0]["miscellaneous-field"]);
      if (endingLabels.length !== 1 || raw.length > 256 * 1024) throw new Error("ending label metadata size");
      const data = JSON.parse(raw), seen = /* @__PURE__ */ new Set();
      if (!data || Array.isArray(data) || data.version !== 1 || Object.keys(data).some((key2) => !["version", "measures"].includes(key2)) || !Array.isArray(data.measures) || data.measures.length > MAX_BARS2) throw new Error("ending label metadata structure");
      for (const entry of data.measures) {
        if (!entry || Array.isArray(entry) || Object.keys(entry).some((key2) => !["measure", "text"].includes(key2)) || !Number.isInteger(entry.measure) || entry.measure < 1 || entry.measure > result.measures.length || seen.has(entry.measure) || !validEndingText(entry.text) || !hasEnding(result.measures[entry.measure - 1])) throw new Error("ending label metadata target");
        if (entry.text !== "" && (entry.text === entry.text.trim() || entry.text.trim() && entry.text.trim() !== result.measures[entry.measure - 1].endingText)) throw new Error("ending label metadata text");
        seen.add(entry.measure);
      }
      for (const entry of data.measures) for (const grid of [result.measures, ...result.parts.map((part) => part.measures).filter(Boolean)]) grid[entry.measure - 1].endingText = entry.text;
    } catch {
      result.warnings.push("Extra lege eindeteksten zijn ongeldig en zijn overgeslagen; de geschreven MusicXML-muziek is behouden.");
    }
  }
  for (const part of result.parts) for (const note of part.notes) {
    if (note.repeatTieTo > (part.measures ?? result.measures).length) {
      delete note.repeatTieTo;
      result.warnings.push("Een bindboog verwijst naar een ontbrekende bronmaat; het ongeldige herhalingsdoel is overgeslagen.");
    }
  }
  const metadata = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-ending-repeats");
  if (metadata.length) {
    try {
      const raw = value(metadata[0]["miscellaneous-field"]);
      if (metadata.length !== 1 || raw.length > 64 * 1024) throw new Error("metadata size");
      const data = JSON.parse(raw), seen = /* @__PURE__ */ new Set();
      if (!data || Array.isArray(data) || data.version !== 1 || Object.keys(data).some((key2) => !["version", "measures"].includes(key2)) || !Array.isArray(data.measures) || data.measures.length > MAX_BARS2) throw new Error("metadata structure");
      for (const entry of data.measures) {
        if (!entry || Array.isArray(entry) || Object.keys(entry).some((key2) => !["measure", "afterJump", "times"].includes(key2)) || !Number.isInteger(entry.measure) || entry.measure < 1 || entry.measure > result.measures.length || seen.has(entry.measure)) throw new Error("metadata measure");
        seen.add(entry.measure);
        if (!Object.hasOwn(entry, "afterJump") && !Object.hasOwn(entry, "times") || Object.hasOwn(entry, "afterJump") && typeof entry.afterJump !== "boolean" || Object.hasOwn(entry, "times") && (!Number.isInteger(entry.times) || entry.times < 2 || entry.times > 16)) throw new Error("metadata repeat");
        const bar = result.measures[entry.measure - 1];
        if (!bar.repeatEnd || !hasEnding(bar)) throw new Error("metadata target");
      }
      for (const entry of data.measures) {
        for (const grid of [result.measures, ...result.parts.map((part) => part.measures).filter(Boolean)]) {
          const bar = grid[entry.measure - 1];
          if (Object.hasOwn(entry, "afterJump")) bar.repeatAfterJump = entry.afterJump;
          if (Object.hasOwn(entry, "times")) bar.repeatEnd = entry.times;
        }
      }
    } catch {
      result.warnings.push("Extra herhaalinstellingen van Guitarist Companion zijn ongeldig en zijn overgeslagen. De geschreven MusicXML-muziek is behouden.");
    }
  }
  const routeMetadata = (child(identification, "miscellaneous") || []).filter((row) => row["miscellaneous-field"] && attrs(row).name === "guitarist-companion-performance-order");
  if (routeMetadata.length) {
    try {
      const raw = value(routeMetadata[0]["miscellaneous-field"]);
      if (routeMetadata.length !== 1 || raw.length > 128 * 1024) throw new Error("route metadata size");
      const data = JSON.parse(raw);
      if (!data || Array.isArray(data) || data.version !== 1 || Object.keys(data).some((key2) => !["version", "measures"].includes(key2))) throw new Error("route metadata structure");
      validatePerformanceOrder(data.measures, result.measures.length);
      for (const part of result.parts) if (part.measures) validatePerformanceOrder(data.measures, part.measures.length);
      result.performanceOrder = data.measures;
    } catch {
      result.warnings.push("De extra uitvoeringsroute van Guitarist Companion is ongeldig en is overgeslagen. De geschreven MusicXML-muziek is behouden.");
    }
  }
  return validatedImportScore(result);
}
async function parseMidi(bytes, { name = "Partituur.mid" } = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 14 || decode.decode(bytes.subarray(0, 4)) !== "MThd" || view.getUint32(4) !== 6) throw new Error("Dit bestand heeft geen geldige MIDI-header.");
  if (view.getUint16(8) > 1) throw new Error("MIDI type 2 bevat losse patronen; exporteer het gekozen patroon als type 0 of 1.");
  const tracks = view.getUint16(10), ppq = view.getUint16(12);
  if (!tracks || tracks > 256 || !ppq || ppq >= 32768) throw new Error("Deze MIDI gebruikt een niet-ondersteunde tijdsverdeling of te veel sporen.");
  const midiPackage = await Promise.resolve().then(() => __toESM(require_Midi(), 1));
  const Midi2 = midiPackage.Midi ?? midiPackage.default?.Midi;
  const file = new Midi2(bytes);
  const score = newScore(name, "MIDI", file.name, 120);
  const mappedTempos = /* @__PURE__ */ new Map([[0, 120]]);
  for (const tempo of file.header.tempos) if (tempoIsValid(tempo.bpm)) mappedTempos.set(tempo.ticks / ppq, tempo.bpm);
  score.tempoMap = [...mappedTempos].sort(([a], [b]) => a - b).map(([beat2, bpm]) => ({ beat: beat2, bpm }));
  score.tempo = score.tempoMap[0].bpm;
  const key2 = file.header.keySignatures.find((entry) => entry.ticks === 0);
  const fifths = key2 && Object.keys(keys).find((value2) => keys[value2] === key2.key);
  if (fifths !== void 0) {
    score.key = key2.scale === "minor" ? minorKeys[fifths] : keys[fifths];
    score.mode = key2.scale;
  }
  const meters2 = /* @__PURE__ */ new Map();
  for (const time of file.header.timeSignatures) if (meterIsValid(...time.timeSignature)) meters2.set(time.ticks / ppq, time.timeSignature);
  let end = 0, count2 = 0;
  for (const [index, track] of file.tracks.entries()) {
    if (!track.notes.length) continue;
    const title = clean(track.name) || clean(track.instrument.name) || `Spoor ${index + 1}`;
    const notes = track.notes.filter((note) => note.durationTicks > 0).map((note) => ({ beat: note.ticks / ppq, duration: note.durationTicks / ppq, midi: note.midi, velocity: note.velocity }));
    count2 += notes.length;
    if (count2 > MAX_NOTES) throw new Error("Kies maximaal 50.000 MIDI-noten.");
    if (!notes.length) continue;
    score.parts.push({ id: `midi-track-${index + 1}`, name: title, instrument: instrumentOf(title, track.instrument.number, track.channel === 9), program: track.instrument.number, channel: track.channel, percussion: track.channel === 9, notes, chords: [] });
    end = Math.max(end, track.durationTicks / ppq, (track.endOfTrackTicks || 0) / ppq);
  }
  score.measures = rhythmicGrid(end, [...meters2].sort(([a], [b]) => a - b).map(([beat2, meter]) => ({ beat: beat2, meter })));
  return validatedImportScore(score);
}
function applyMeasureKeys(bars, changes) {
  return changes.size ? bars.map((bar, index) => changes.has(index) ? { ...bar, ...changes.get(index) } : bar) : bars;
}

// feedback-024-runtime-entry.mjs
var import_midi = __toESM(require_Midi(), 1);

// src/parts-workspace.mjs
var clone = (v) => structuredClone(v);
var own2 = (object2, key2) => Object.hasOwn(object2, key2);
function freshId(parts, base = "part") {
  const used = new Set(parts.map((p) => p.id));
  let id = String(base).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 100) || "part", n = 2;
  if (["__proto__", "prototype", "constructor"].includes(id)) id = "part-" + id;
  if (!used.has(id)) return id;
  while (used.has(id + "-" + n)) n++;
  return id + "-" + n;
}
function defaults(score, part) {
  const instrument = instrumentDefinition(part), sourceClefs = (part.measures ?? score.measures).some((bar) => bar.staffClefs?.length), settings = {
    ...createArrangementOptions(score, part.id),
    ...!sourceClefs ? { clef: instrument.clef } : {},
    notation: instrument.guitarCapable ? "both" : "staff"
  };
  const sound = instrumentPlaybackPreset(part);
  return { settings, practice: {
    firstMeasure: 1,
    lastMeasure: (part.measures ?? score.measures).length,
    bpm: part.tempo ?? score.tempo,
    followTempo: true,
    loops: 1,
    countInBars: 1,
    click: true,
    backing: true,
    mode: "score",
    instrumentProgram: instrument.program,
    instrumentPreset: typeof sound === "string" ? sound : `0:0:${sound}:0`,
    attempts: []
  } };
}
var check = validateWorkspaceProject;
function createPartsWorkspace(input, options = {}) {
  const project = input?.score ? input : { score: input };
  verifyScore(project.score);
  const score = clone(project.score), partId = options.partId ?? project.partId ?? score.parts[0].id, part = score.parts.find((p) => p.id === partId);
  if (!part) throw Error("Kies een bestaande partij.");
  const partStates = Object.assign(/* @__PURE__ */ Object.create(null), clone(project.partStates ?? {}));
  for (const row of score.parts) if (!own2(partStates, row.id)) partStates[row.id] = defaults(score, row);
  const base = defaults(score, part), settings = { ...base.settings, ...partStates[partId].settings, ...project.settings ?? {}, ...options.settings ?? {} }, practice = { ...base.practice, ...partStates[partId].practice, ...project.practice ?? {}, ...options.practice ?? {} };
  partStates[partId] = { settings: clone(settings), practice: clone(practice) };
  const result = check({ score, partId, settings, practice, partStates, documents: project.documents ?? {} });
  return options.source ? attachWorkspaceSource(result, options.source) : result;
}
function storeActivePart(workspace, { settings = workspace.settings, practice = workspace.practice } = {}) {
  if (!workspace?.score?.parts?.some((p) => p.id === workspace.partId)) throw Error("Kies een bestaande actieve partij.");
  const active = { settings: clone(settings ?? {}), practice: clone(practice ?? {}) };
  return { ...workspace, ...active, partStates: { ...workspace.partStates ?? {}, [workspace.partId]: clone(active) } };
}
function mutableWorkspace(workspace) {
  const next = storeActivePart(workspace);
  return { ...next, score: clone(next.score), partStates: clone(next.partStates), documents: { ...next.documents ?? {} } };
}
function switchWorkspacePart(workspace, partId) {
  const next = storeActivePart(workspace), part = next.score.parts.find((p) => p.id === partId);
  if (!part) throw Error("Deze partij staat niet in de werkmap.");
  const state = next.partStates[partId] ?? defaults(next.score, part);
  return { ...next, partId, settings: clone(state.settings), practice: clone(state.practice) };
}
function sourceDocument(source) {
  if (!source || source.localReference === true) return null;
  let base64 = source.base64;
  if (base64 === void 0) {
    const bytes = source.bytes instanceof Uint8Array ? source.bytes : source.bytes instanceof ArrayBuffer ? new Uint8Array(source.bytes) : null;
    if (!bytes?.length || bytes.length > MAX_EMBEDDED_SOURCE_BYTES) throw Error("Voeg een bronbestand van maximaal 20 MB toe.");
    let binary = "";
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    base64 = btoa(binary);
  }
  return { name: String(source.name ?? "Bron.pdf"), mime: source.mime ?? "application/pdf", ...source.sha256 ? { sha256: source.sha256 } : {}, base64 };
}
function linkSource(part, source) {
  if (typeof source.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(source.sha256)) throw Error("De lokale PDF-bron mist een geldige controlehash.");
  part.origin = { ...part.origin ?? {}, filename: String(source.name ?? "Bron.pdf"), format: "PDF", sourceSha256: source.sha256 };
  delete part.sourceId;
}
function attachWorkspaceSource(workspace, source, { partIds = workspace.score.parts.map((p) => p.id) } = {}) {
  const next = mutableWorkspace(workspace);
  if (source?.localReference === true) {
    for (const part of next.score.parts) if (partIds.includes(part.id)) linkSource(part, source);
    return check(next);
  }
  const document2 = sourceDocument(source);
  if (!document2) throw Error("Geef een bronbestand op.");
  const documents = next.documents ?? {}, id = Object.entries(documents).find(([, d]) => d.base64 === document2.base64)?.[0] ?? freshId(Object.keys(documents).map((id2) => ({ id: id2 })), document2.sha256 ?? "source");
  documents[id] = document2;
  next.documents = documents;
  for (const part of next.score.parts) if (partIds.includes(part.id)) {
    part.sourceId = id;
    if (document2.sha256) part.origin = { ...part.origin ?? {}, sourceSha256: document2.sha256 };
  }
  return check(next);
}
function standalonePartProject(workspace, partId = workspace.partId) {
  const current = switchWorkspacePart(workspace, partId), part = clone(current.score.parts.find((p) => p.id === partId));
  const score = {
    ...clone(current.score),
    title: part.title ?? current.score.title,
    parts: [part],
    measures: clone(part.measures ?? current.score.measures),
    key: part.key ?? current.score.key,
    mode: part.mode ?? current.score.mode,
    tempo: part.tempo ?? current.score.tempo,
    tempoMap: clone(part.tempoMap ?? current.score.tempoMap ?? []),
    origin: clone(part.origin ?? current.score.origin ?? {}),
    formText: part.formText ?? current.score.formText,
    composer: part.composer ?? current.score.composer
  };
  if (part.performanceOrder) score.performanceOrder = clone(part.performanceOrder);
  else if (part.independent) delete score.performanceOrder;
  if (part.independent) {
    if (part.recognition) score.recognition = clone(part.recognition);
    else delete score.recognition;
    score.rhythmUnknown = part.rhythmUnknown ?? false;
    score.warnings = clone(part.warnings ?? []);
  }
  if (score.noteCompositionEdits?.partId === partId) {
    score.noteCompositionEdits.originalParts = (score.noteCompositionEdits.originalParts ?? []).filter((p) => p.id === partId);
    score.noteCompositionEdits.operations = score.noteCompositionEdits.operations.filter((op) => !op.partId || op.partId === partId);
  } else delete score.noteCompositionEdits;
  delete score.compositionEdits;
  delete score.structureCompositionEdits;
  const documents = part.sourceId ? { [part.sourceId]: clone(current.documents[part.sourceId]) } : {};
  return check({ ...current, score, partStates: { [partId]: clone(current.partStates[partId]) }, documents });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  COMPOSITION_GROUPS,
  COMPOSITION_TOOLS,
  HARMONY_GROUPS,
  HARMONY_TOOLS,
  Midi,
  arrangeScore,
  createPartsWorkspace,
  expandTempoMap,
  instrumentDefinition,
  parseHarmonyChord,
  parseMidi,
  parseMusicXml,
  parseProject,
  performedScoreTiming,
  planPractice,
  practicePosition,
  projectBytes,
  scaleFamily,
  scoreTempoPoints,
  standalonePartProject,
  tempoAt,
  tempoBeatAtSeconds,
  tempoSeconds,
  verifyScore
});
