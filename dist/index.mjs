// ../../../tmp/kern-build/node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// ../../../tmp/kern-build/node_modules/hono/dist/utils/buffer.js
var bufferToFormData = (arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};

// ../../../tmp/kern-build/node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = (request) => "headers" in request;
var parseBody = async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
};
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
var handleParsingAllValues = (form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
};
var handleParsingNestedValues = (form, key, value, state) => {
  if (/(?:^|\.)__proto__\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
};
var throwNestingLimitExceeded = () => {
  throw new Error("Nesting limit exceeded");
};

// ../../../tmp/kern-build/node_modules/hono/dist/utils/url.js
var splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
};
var splitRoutingPath = (routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = (path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
};
var replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
};
var patternCache = {};
var getPattern = (label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^${match2[2]}(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^${match2[2]}$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder(match2);
      } catch {
        return match2;
      }
    });
  }
};
var tryDecodeURI = (str) => tryDecode(str, decodeURI);
var getPath = (request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      return tryDecodeURI(path.includes("%25") ? path.replace(/%25/g, "%2525") : path);
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
};
var getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
var mergePath = (base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
var checkOptionalParameter = (path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};
var tryDecodeURIComponent = (str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str;
var _decodeURI = (value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
};
var _getQueryParam = (url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && key.indexOf("%") === -1 && key.indexOf("+") === -1) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
};
var getQueryParam = _getQueryParam;
var getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
var decodeURIComponent_ = decodeURIComponent;

// ../../../tmp/kern-build/node_modules/hono/dist/request.js
var HonoRequest = class {
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw2.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw2[key]();
  };
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = (value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
};
var resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
};

// ../../../tmp/kern-build/node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = (contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
};
var createResponseInstance = (body, init) => new Response(body, init);
var Context = class {
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = (...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  };
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = (layout) => this.#layout = layout;
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = () => this.#layout;
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = (renderer) => {
    this.#renderer = renderer;
  };
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = (name, value, options) => {
    if (this.finalized) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  };
  status = (status) => {
    this.#status = status;
  };
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = (key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  };
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = (key) => {
    return this.#var ? this.#var.get(key) : void 0;
  };
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = (...args) => this.#newResponse(...args);
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = (data, arg, headers) => this.#newResponse(data, arg, headers);
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = (text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  };
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = (object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  };
  html = (html, arg, headers) => {
    const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  };
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = (location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  };
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = () => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  };
};

// ../../../tmp/kern-build/node_modules/hono/dist/compose.js
var compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err2) {
        if (err2 instanceof Error && onError) {
          context.error = err2;
          res = await onError(err2, context);
          isError = true;
        } else throw err2;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
  };
};

// ../../../tmp/kern-build/node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};

// ../../../tmp/kern-build/node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// ../../../tmp/kern-build/node_modules/hono/dist/hono-base.js
var notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
var errorHandler = (err2, c) => {
  if ("getResponse" in err2) {
    const res = err2.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err2);
  return c.text("Internal Server Error", 500);
};
var Hono = class Hono2 {
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res;
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = (request) => request;
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    replaceRequest ||= (() => {
      const mergedPath = mergePath(this._basePath, path);
      const pathPrefixLength = mergedPath === "/" ? 0 : mergedPath.length;
      return (request) => {
        const url = new URL(request.url);
        url.pathname = this.getPath(request).slice(pathPrefixLength) || "/";
        return new Request(url, request);
      };
    })();
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest(c.req.raw), ...getOptions(c));
      if (res) return res;
      await next();
    };
    this.#addRoute("ALL", mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err2, c) {
    if (err2 instanceof Error) return this.errorHandler(err2, c);
    throw err2;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err2) {
        return this.#handleError(err2, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err2) => this.#handleError(err2, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err2) {
        return this.#handleError(err2, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  };
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = () => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  };
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/utils.js
var createNullObject = () => /* @__PURE__ */ Object.create(null);

// ../../../tmp/kern-build/node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = ((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  });
  this.match = match2;
  return match2(method, path);
}

// ../../../tmp/kern-build/node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/.*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === ".*" || a === "(?:|/.*)") return b === "(?:|/.*)" ? -1 : 1;
  else if (b === ".*" || b === "(?:|/.*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class Node2 {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, isStatic) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ".*"
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (regexpStr === ".*") throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== ".*" && regexpStr !== "(?:|/.*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== ".*" && k !== "(?:|/.*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== ".*" && k !== "(?:|/.*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = isStatic ? -1 : index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    if (isStatic) {
      this.#root.insert(path.split(""), 0, [], this.#context, true);
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{[^}]+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./g) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, false);
    this.paths[path] = [this.#index++, paramAssoc];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/reg-exp-router/router.js
var wildcardRegExpCache = createNullObject();
function buildWildcardRegExp(path) {
  return wildcardRegExpCache[path] ??= new RegExp(`^${path.replace(/\/:[^/{}]+(?:\{\[\^\/]\+})?(?=[/{]|$)|\/?\*$|([.\\+*[^\]$()?{}|])/g, (match2, metaChar) => metaChar ? `\\${metaChar}` : match2 === "/*" ? TAIL_WILDCARD_REG_EXP_STR : match2 === "*" ? ".*" : `/:${LABEL_REG_EXP_STR}`)}$`);
}
function findMiddleware(middleware, path) {
  for (const k of Object.keys(middleware).sort((a, b) => b.length - a.length)) if (buildWildcardRegExp(k).test(path)) return [...middleware[k]];
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #middleware;
  #routes;
  #tries;
  constructor() {
    this.#middleware = { ["ALL"]: createNullObject() };
    this.#routes = { ["ALL"]: createNullObject() };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const middleware = this.#middleware;
    const routes = this.#routes;
    if (!middleware) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    if (!middleware[method]) {
      this.#tries[method] = new Trie();
      for (const handlerMap of [middleware, routes]) {
        handlerMap[method] = createNullObject();
        for (const p in handlerMap["ALL"]) {
          handlerMap[method][p] = [...handlerMap["ALL"][p]];
          this.#insertPath(method, p);
        }
      }
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(middleware) : [method];
    if (/\*$/.test(path)) {
      const re = buildWildcardRegExp(path);
      for (const m of methods) if (!middleware[m][path]) {
        this.#insertPath(m, path);
        middleware[m][path] = findMiddleware(middleware[m], path) || findMiddleware(middleware["ALL"], path) || [];
      }
      for (const handlerMap of [middleware, routes]) for (const m of methods) for (const p in handlerMap[m]) re.test(p) && handlerMap[m][p].push([handler, path]);
      return;
    }
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!routes[m][path2]) {
        this.#insertPath(m, path2);
        routes[m][path2] = findMiddleware(middleware[m], path2) || findMiddleware(middleware["ALL"], path2) || [];
      }
      routes[m][path2].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#routes)) matchers[method] = this.#buildMatcher(method);
    this.#middleware = this.#routes = this.#tries = void 0;
    wildcardRegExpCache = createNullObject();
    return matchers;
  }
  #buildMatcher(method) {
    const middleware = this.#middleware[method];
    const routes = this.#routes[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    for (const r of [middleware, routes]) for (const path in r) {
      const handlers = r[path];
      const pathData = trie.paths[path];
      if (!pathData) {
        staticMap[path] = [handlers.map(([h]) => [h, createNullObject()]), emptyParam];
        continue;
      }
      handlerData[pathData[0]] = handlers.map(([h, handlerPath]) => [h, trie.paths[handlerPath][1].reduceRight((map, [key], i) => {
        map[key] = paramReplacementMap[pathData[1][i][1]];
        return map;
      }, createNullObject())]);
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    curNode.#methods.push({ [method]: {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    } });
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  name = "TrieRouter";
  #node = new Node3();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// ../../../tmp/kern-build/node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// src/db.ts
var REPO_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function registry(env, op, args = {}) {
  const stub = env.REGISTRY.get(env.REGISTRY.idFromName("registry"));
  const res = await stub.fetch("https://registry/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ op, args })
  });
  const body = await res.json();
  if (!res.ok || !body.ok) throw new Error(`registry ${op} failed: ${body.error ?? res.status}`);
  return body.data;
}
async function getRepo(env, name) {
  return registry(env, "getRepo", { name });
}
async function listRepos(env) {
  return registry(env, "listRepos");
}
async function createRepo(env, name, description) {
  const { created } = await registry(env, "createRepo", {
    name,
    description,
    created_at: Math.floor(Date.now() / 1e3)
  });
  return created;
}
async function setRepoVisibility(env, name, isPrivate) {
  return registry(env, "setRepoVisibility", { name, is_private: isPrivate ? 1 : 0 });
}
async function audit(env, action, detail) {
  try {
    await registry(env, "audit", { at: Math.floor(Date.now() / 1e3), action, detail });
  } catch {
  }
}
async function mintToken(env, label, scope, ttlSeconds) {
  const plaintext = `kern_${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
  const hash = await sha256Hex(plaintext);
  const now = Math.floor(Date.now() / 1e3);
  const row = {
    id: crypto.randomUUID(),
    token_hash: hash,
    name: label,
    scope,
    created_at: now,
    expires_at: ttlSeconds === null ? null : now + ttlSeconds,
    revoked_at: null
  };
  await registry(env, "insertToken", { row });
  return { row, plaintext };
}
async function lookupToken(env, plaintext) {
  if (!plaintext) return null;
  const row = await registry(env, "lookupTokenByHash", { hash: await sha256Hex(plaintext) });
  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.expires_at !== null && row.expires_at < Math.floor(Date.now() / 1e3)) return null;
  return row;
}
async function revokeToken(env, id) {
  const { revoked } = await registry(env, "revokeToken", { id, at: Math.floor(Date.now() / 1e3) });
  return revoked;
}
async function listTokens(env) {
  return registry(env, "listTokens");
}
function scopeCovers(have, need) {
  if (have === "admin") return true;
  if (have === "write") return need !== "admin";
  return need === "read";
}

// src/auth.ts
function parseBasic(header) {
  if (!header?.startsWith("Basic ")) return null;
  try {
    const decoded = atob(header.slice("Basic ".length));
    const sep = decoded.indexOf(":");
    if (sep < 0) return null;
    return { user: decoded.slice(0, sep), pass: decoded.slice(sep + 1) };
  } catch {
    return null;
  }
}
async function resolveToken(c) {
  const env = c.env;
  const auth = c.req.header("Authorization");
  if (auth?.startsWith("Bearer ")) {
    const row = await lookupToken(env, auth.slice("Bearer ".length).trim());
    if (row) return row;
  }
  const basic = parseBasic(auth);
  if (basic) {
    if (basic.pass === env.ADMIN_TOKEN) {
      return { id: "admin", token_hash: "", name: "admin", scope: "admin", created_at: 0, expires_at: null, revoked_at: null };
    }
    const row = await lookupToken(env, basic.pass);
    if (row) return row;
  }
  const cookie = c.req.header("Cookie");
  if (cookie) {
    const match2 = /(?:^|;\s*)kern_session=([^;]+)/.exec(cookie);
    if (match2) {
      const row = await lookupToken(env, decodeURIComponent(match2[1]));
      if (row) return row;
    }
  }
  return null;
}
function unauthorized(message) {
  return new Response(message + "\n", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Kern"' } });
}
function requireGitRead() {
  return async (c, next) => {
    const token = await resolveToken(c);
    if (token && scopeCovers(token.scope, "read")) {
      c.set("token", token);
      return next();
    }
    const repo = await getRepo(c.env, (c.req.param("repo") ?? "").replace(/\.git$/, ""));
    if (repo && !repo.is_private) {
      c.set("token", ANONYMOUS_READ);
      return next();
    }
    return unauthorized("authentication required");
  };
}
var ANONYMOUS_READ = { id: "anonymous", token_hash: "", name: "anonymous", scope: "read", created_at: 0, expires_at: null, revoked_at: null };
function requireScope(need) {
  return async (c, next) => {
    const token = await resolveToken(c);
    if (!token || !scopeCovers(token.scope, need)) {
      return unauthorized("authentication required");
    }
    c.set("token", token);
    await next();
  };
}

// src/engine/index.ts
function engineFor(env) {
  if (!env.REPOS) {
    throw new Error("Kern engine unavailable: the REPOS durable-object binding is missing from this deployment");
  }
  return {
    // Fetching the /init path materializes the DO (and its SQLite schema)
    // so the registry never claims a repo with no storage behind it.
    async create(name) {
      await repoStub(env, name).fetch("https://do/init");
    },
    // The Git-Protocol header is dropped on purpose: it requests protocol
    // v2, and Kern implements v0. Clients fall back to v0 cleanly when the
    // header never arrives.
    async handleGitRequest(name, req) {
      const headers = new Headers(req.headers);
      headers.delete("Git-Protocol");
      return repoStub(env, name).fetch(new Request(req.url, { method: req.method, headers, body: req.body }));
    }
  };
}
function repoStub(env, name) {
  return env.REPOS.get(env.REPOS.idFromName(name));
}

// src/git.ts
function repoNameFromParam(repo) {
  return repo.replace(/\.git$/, "");
}
async function resolveGitRepo(c, scope) {
  const name = repoNameFromParam(c.req.param("repo") ?? "");
  const token = c.get("token");
  const repo = await getRepo(c.env, name);
  if (!repo) {
    return token ? c.text("repository not found", 404) : unauthorized("authentication required");
  }
  if (!scopeCovers(token.scope, scope)) {
    return c.text(`this token is not allowed to ${scope === "write" ? "push" : "read"} ${name}`, 403);
  }
  return { name };
}
async function handleInfoRefs(c) {
  const service = c.req.query("service");
  if (service !== "git-upload-pack" && service !== "git-receive-pack") {
    return c.text("unsupported git service", 400);
  }
  const resolved = await resolveGitRepo(c, service === "git-receive-pack" ? "write" : "read");
  if (resolved instanceof Response) return resolved;
  await audit(c.env, "git:info-refs", `${resolved.name} ${service} by ${c.get("token").name}`);
  return engineFor(c.env).handleGitRequest(resolved.name, c.req.raw);
}
async function handlePack(c) {
  const service = c.req.path.endsWith("/git-receive-pack") ? "git-receive-pack" : "git-upload-pack";
  const resolved = await resolveGitRepo(c, service === "git-receive-pack" ? "write" : "read");
  if (resolved instanceof Response) return resolved;
  if (service === "git-receive-pack") {
    await audit(c.env, "git:push", `${resolved.name} by ${c.get("token").name}`);
  }
  return engineFor(c.env).handleGitRequest(resolved.name, c.req.raw);
}

// src/landing.html
var landing_default = `<!DOCTYPE html><html data-dpl-id="dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4" lang="en" class="X4se3G_variable Gb1_vG_variable"><head><meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><link rel="preload" href="https://decimal.app/_next/static/immutable/media/234d9015b631dab9-s.p.10f31zp4gc5wb.woff2" as="font" crossorigin="" type="font/woff2"/><link rel="preload" href="https://decimal.app/_next/static/immutable/media/797e433ab948586e-s.p.1v5bejj26fx9h.woff2" as="font" crossorigin="" type="font/woff2"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" as="image" href="#"/><link rel="preload" href="#" as="image"/><style data-inlined="/_next/static/immutable/chunks/0o6kbs57_uy_k.css">
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/a440747434783fbe-s.3ykghqjb5ppsz.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/3aa4d934eba90e8b-s.0lmgotk6waklk.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/1ce0dcbf49a4d2fc-s.0ec3e76flwb9j.woff2")format("woff2");unicode-range:U+1F??}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/2edaebbda2e96a79-s.3l17ub4npw-5z.woff2")format("woff2");unicode-range:U+370-377,U+37A-37F,U+384-38A,U+38C,U+38E-3A1,U+3A3-3FF}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/704a14dc8309e245-s.2_16a3jj3m9yb.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/c88e89b5552bf96c-s.3xt4epvyjlv6l.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/234d9015b631dab9-s.p.10f31zp4gc5wb.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}@font-face{font-family:Inter Fallback;src:local(Arial);ascent-override:90.44%;descent-override:22.52%;line-gap-override:0.0%;size-adjust:107.12%}.X4se3G_className{font-family:Inter,Inter Fallback;font-style:normal}.X4se3G_variable{--font-inter:"Inter", "Inter Fallback"}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/5ce348bf30bf5439-s.27spqqad3wyeo.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/4fa387ec64143e14-s.3f4zuumv8svu0.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/6306c77e7c8268e4-s.34r5yzckw0h2s.woff2")format("woff2");unicode-range:U+2000-2001,U+2004-2008,U+200A,U+23B8-23BD,U+2500-259F}@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/7d817b4c03b0c5f1-s.2jyz_zw3a8jit.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/bbc41e54d2fcbd21-s.30bdpjkrtcces.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/797e433ab948586e-s.p.1v5bejj26fx9h.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}@font-face{font-family:Geist Mono Fallback;src:local(Arial);ascent-override:74.67%;descent-override:21.92%;line-gap-override:0.0%;size-adjust:134.59%}.Gb1_vG_className{font-family:Geist Mono,Geist Mono Fallback;font-style:normal}.Gb1_vG_variable{--font-geist-mono:"Geist Mono", "Geist Mono Fallback"}
.qdM01q_gear{transform-box:fill-box;transform-origin:50%;transition:transform 1.4s cubic-bezier(.4,0,.2,1)}.qdM01q_mark:hover .qdM01q_gear{transform:rotate(360deg)}@media (prefers-reduced-motion:reduce){.qdM01q_gear{transition:none}.qdM01q_mark:hover .qdM01q_gear{transform:none}}
.yhzQLG_trigger{flex-shrink:0;align-items:center;gap:8px;display:inline-flex}.yhzQLG_backdrop{z-index:999;position:fixed;inset:0}.yhzQLG_menu{z-index:1000;border:1px solid var(--neutral-200);background:#fff;border-radius:12px;flex-direction:column;min-width:224px;padding:6px;animation:.1s ease-out yhzQLG_menuIn;display:flex;position:fixed;box-shadow:0 1px 2px #0d11170a,0 12px 32px #0d11171f}@keyframes yhzQLG_menuIn{0%{opacity:0;transform:translateY(-4px)scale(.98)}to{opacity:1;transform:none}}.yhzQLG_item{cursor:pointer;text-align:left;width:100%;font-family:var(--font-sans);letter-spacing:-.16px;color:var(--text-primary);white-space:nowrap;background:0 0;border:none;border-radius:8px;align-items:center;gap:12px;padding:9px 12px 9px 10px;font-size:14px;font-weight:500;display:flex}.yhzQLG_item:hover{background:var(--neutral-100)}.yhzQLG_itemIcon{color:var(--neutral-500);display:inline-flex}.yhzQLG_item:hover .yhzQLG_itemIcon{color:var(--text-primary)}
._9fWxfa_header{z-index:50;border-bottom:1px solid var(--neutral-200);background:#fff;width:100%;position:sticky;top:0}._9fWxfa_inner{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:24px;max-width:1248px;height:64px;margin:0 auto;padding:0 24px;display:grid;position:relative}._9fWxfa_navCh{color:var(--neutral-300);pointer-events:none;z-index:1;line-height:0;position:absolute;bottom:0}._9fWxfa_navChLeft{left:max(24px,50vw - 600px);transform:translate(calc(.25px - 50%),calc(50% + .25px))}._9fWxfa_navChRight{right:max(24px,50vw - 600px);transform:translate(calc(50% - .75px),calc(50% + .25px))}._9fWxfa_inner>:first-child{justify-self:start}._9fWxfa_logo{flex-shrink:0;align-items:center;gap:8px;display:flex}._9fWxfa_nav{justify-self:center;align-items:center;gap:2px;display:flex}._9fWxfa_navItem{font-family:var(--font-sans);letter-spacing:normal;color:var(--text-tertiary);cursor:pointer;background:0 0;border:none;border-radius:6px;align-items:center;gap:6px;padding:9px 15px;font-size:13px;font-weight:450;line-height:16px;transition:background .15s;display:inline-flex}._9fWxfa_navItem:hover,._9fWxfa_navItem[aria-expanded=true]{background:var(--neutral-100)}._9fWxfa_navChevron{transition:transform .2s}._9fWxfa_navChevronOpen{transform:rotate(180deg)}._9fWxfa_menuLayer{pointer-events:none;z-index:60;width:100%;height:0;position:absolute;top:calc(100% + 6px);left:0}._9fWxfa_menuCard{border:1px solid var(--neutral-200);opacity:0;transform-origin:top;will-change:transform, opacity;background:#fff;border-radius:18px;transition:opacity .16s,transform .22s cubic-bezier(.23,1,.32,1),height .22s cubic-bezier(.23,1,.32,1);position:absolute;top:0;left:0;overflow:hidden;transform:translateY(-6px)scale(.985);box-shadow:0 12px 32px -12px #0d111729}._9fWxfa_menuCard[data-open=true]{opacity:1;transform:translateY(0)scale(1)}._9fWxfa_panel{opacity:0;transition:opacity .14s,transform .22s cubic-bezier(.23,1,.32,1);position:absolute;top:0;left:0}._9fWxfa_dropdownInner{grid-template-columns:1fr;width:min(640px,100vw - 48px);padding:24px;display:grid}._9fWxfa_dropdownWide{grid-template-columns:minmax(0,1fr) 260px;gap:24px}._9fWxfa_dropdownList{grid-template-columns:1fr 1fr;align-content:start;gap:4px 16px;display:grid}._9fWxfa_dropdownWide ._9fWxfa_dropdownList{grid-template-columns:1fr}._9fWxfa_groupLabel{color:var(--neutral-500);grid-column:1/-1;padding:0 8px 8px;font-size:12px;line-height:18px;display:block}._9fWxfa_dropdownItem{border-radius:8px;align-items:flex-start;gap:8px;padding:8px;transition:background .16s;display:flex}._9fWxfa_dropdownItem:hover,._9fWxfa_dropdownItem:focus-visible{background:var(--neutral-50)}._9fWxfa_dropdownIcon{flex-shrink:0;padding-top:0;display:flex}._9fWxfa_dropdownIcon img{width:20px;height:20px}._9fWxfa_dropdownText{flex-direction:column;gap:4px;min-width:0;display:flex}._9fWxfa_dropdownTitle{color:var(--text-primary);font-size:14px;font-weight:500;line-height:20px}._9fWxfa_dropdownDesc{color:var(--neutral-500);font-size:12px;font-weight:400;line-height:16px}._9fWxfa_featured{border-left:1px solid var(--neutral-200);flex-direction:column;gap:10px;padding-left:24px;display:flex}._9fWxfa_featured ._9fWxfa_groupLabel{padding:0}._9fWxfa_featuredArt{border-radius:10px;height:128px;display:block;overflow:hidden}._9fWxfa_featuredArt img{object-fit:cover;width:100%;height:100%;display:block}._9fWxfa_featuredText{flex-direction:column;gap:6px;display:flex}._9fWxfa_featuredTitle{color:var(--text-primary);font-size:14px;font-weight:500;line-height:20px}._9fWxfa_featuredDesc{-webkit-line-clamp:2;color:var(--neutral-500);-webkit-box-orient:vertical;font-size:12px;line-height:16px;display:-webkit-box;overflow:hidden}._9fWxfa_featuredCta{color:var(--text-primary);align-items:center;gap:6px;font-size:13px;display:flex}._9fWxfa_featured:hover ._9fWxfa_featuredCta{text-underline-offset:4px;text-decoration:underline}._9fWxfa_dropdownItem:focus-visible,._9fWxfa_featured:focus-visible{outline:2px solid var(--marigold-700);outline-offset:2px}._9fWxfa_actions{flex-shrink:0;justify-self:end;align-items:center;gap:8px;display:flex}._9fWxfa_menuToggle{width:40px;height:40px;color:var(--icon-default);cursor:pointer;background:0 0;border:none;justify-content:center;align-items:center;margin-right:-8px;padding:0;display:none}._9fWxfa_mobilePanel{background:var(--neutral-50);border-top:1px solid var(--neutral-100);flex-direction:column;gap:16px;padding:8px 24px 20px;display:none}._9fWxfa_mobileNav,._9fWxfa_mobileNavGroup{flex-direction:column;display:flex}._9fWxfa_mobileSubNav{flex-direction:column;padding-left:12px;display:flex}._9fWxfa_mobileSubItem{font-family:var(--font-sans);color:var(--neutral-500);border-bottom:1px solid var(--neutral-100);padding:10px 0;font-size:15px;font-weight:500;line-height:18px}._9fWxfa_mobileSubItem:hover{color:var(--text-primary)}._9fWxfa_mobileNavItem{font-family:var(--font-sans);font-size:var(--body-md);letter-spacing:-.16px;color:var(--text-primary);border:none;border-bottom:1px solid var(--neutral-100);cursor:pointer;text-align:left;background:0 0;align-items:center;gap:4px;padding:12px 0;font-weight:500;line-height:20px;display:flex}._9fWxfa_mobileNavItem:hover{opacity:.6}._9fWxfa_mobileActions{flex-direction:column;align-items:flex-start;gap:12px;padding-top:4px;display:flex}._9fWxfa_mobileLogin{font-family:var(--font-sans);font-size:var(--body-md);color:var(--text-primary);cursor:pointer;padding:4px 0;font-weight:500;line-height:20px}@media (max-width:960px){._9fWxfa_inner{justify-content:space-between;display:flex}._9fWxfa_nav,._9fWxfa_actions,._9fWxfa_menuLayer,._9fWxfa_navCh{display:none}._9fWxfa_menuToggle{display:inline-flex}._9fWxfa_mobilePanelOpen{display:flex}}._9fWxfa_navItem{white-space:nowrap}._9fWxfa_navItem:focus-visible,._9fWxfa_menuToggle:focus-visible{outline:2px solid var(--marigold-700);outline-offset:3px}._9fWxfa_menuBridge{height:22px;position:absolute;top:-22px}@media (prefers-reduced-motion:reduce){._9fWxfa_menuCard,._9fWxfa_panel,._9fWxfa_navChevron,._9fWxfa_navItem,._9fWxfa_dropdownItem{transition:none}}
._z7TWW_cell{flex:none;display:block}
.PLqmTG_frame{max-width:1248px;margin:0 auto;padding:0 24px;position:relative}.PLqmTG_guides{border-left:1px solid var(--neutral-200);border-right:1px solid var(--neutral-200);pointer-events:none;z-index:0;position:absolute;inset:0 24px}.PLqmTG_content{z-index:1;position:relative}
.nLpYKa_wall{--line:var(--neutral-200);padding:24px 0 0}.nLpYKa_eyebrow{text-align:center;font:var(--type-body);letter-spacing:normal;text-transform:none;color:var(--neutral-500);margin:0 0 24px;padding-inline:24px}.nLpYKa_band{border-top:1px solid var(--line)}.nLpYKa_viewport{overflow:hidden}.nLpYKa_track{will-change:transform;width:max-content;display:flex}.nLpYKa_seq{flex:none;display:flex}.nLpYKa_cell{border-left:1px solid var(--line);flex:none;justify-content:center;align-items:center;width:clamp(200px,20vw,264px);min-height:104px;padding:16px;display:flex;position:relative}.nLpYKa_seq:first-child .nLpYKa_cell:first-child{border-left:none}.nLpYKa_logo{filter:brightness(0);opacity:.9;transition:opacity .15s;display:block}.nLpYKa_omnea{aspect-ratio:298/122;opacity:.9;background:#000;height:54px;transition:opacity .15s;display:block;-webkit-mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat;mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat}.nLpYKa_linkCell:hover .nLpYKa_logo,.nLpYKa_linkCell:hover .nLpYKa_omnea{opacity:1}.nLpYKa_caseStudy{font-family:var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--marigold-700);pointer-events:none;justify-content:center;align-items:center;gap:7px;font-size:12px;font-weight:500;transition:color .15s;display:inline-flex;position:absolute;top:calc(50% + 26px);left:0;right:0}.nLpYKa_linkCell:hover .nLpYKa_caseStudy{color:var(--marigold-900)}.nLpYKa_caseArrow{transition:transform .15s}.nLpYKa_linkCell:hover .nLpYKa_caseArrow{transform:translate(2px)}.nLpYKa_staticViewport{scrollbar-width:none;overflow-x:auto}.nLpYKa_staticViewport::-webkit-scrollbar{display:none}.nLpYKa_static{min-width:100%}.nLpYKa_static .nLpYKa_seq{flex:1}.nLpYKa_static .nLpYKa_cell{flex:1 0 auto}@media (max-width:760px){.nLpYKa_cell{width:clamp(168px,44vw,200px);min-height:96px}}
.hUlLAq_head{text-align:center;flex-direction:column;align-items:center;max-width:min(720px,100% - 48px);margin:0 auto;display:flex}.hUlLAq_back{color:var(--neutral-500);align-items:center;gap:8px;margin-bottom:24px;font-size:14px;font-weight:500;display:inline-flex}.hUlLAq_back:hover{color:var(--text-primary)}.hUlLAq_backArrow{display:inline-flex;transform:rotate(180deg)}.hUlLAq_title{max-width:720px;font-family:var(--font-sans);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:8px 0 0;font-size:36px;font-weight:500;line-height:1.12}.hUlLAq_dek{max-width:620px;font:var(--type-body);color:var(--neutral-600);margin:20px 0 0}.hUlLAq_byline{color:var(--neutral-500);align-items:center;gap:10px;margin-top:28px;font-size:14px;display:flex}.hUlLAq_author{color:var(--text-primary);font-weight:500}.hUlLAq_dot{color:var(--neutral-300)}.hUlLAq_shell{position:relative}.hUlLAq_cover{width:min(960px,100% - 48px);height:auto;margin:40px auto 0;display:block}.hUlLAq_prose{max-width:min(680px,100% - 48px);margin:56px auto 0}.hUlLAq_toc{display:none}@media (min-width:1280px){.hUlLAq_toc{width:44px;display:block;position:absolute;top:56px;bottom:0;left:16px}}.hUlLAq_tocList{flex-direction:column;align-items:flex-start;gap:1px;width:38px;margin:0;padding:0;list-style:none;display:flex;position:sticky;top:50%;transform:translateY(-50%)}.hUlLAq_tocList li{display:block;position:relative}.hUlLAq_tocList a{align-items:center;gap:12px;padding:5px 0;text-decoration:none;display:flex}.hUlLAq_bar{background:var(--neutral-300);border-radius:1px;flex:none;height:2px;transition:width .2s,background .2s;display:block}.hUlLAq_lvl2 .hUlLAq_bar{width:30px}.hUlLAq_lvl3 .hUlLAq_bar{width:18px}.hUlLAq_lvl4 .hUlLAq_bar{width:10px}.hUlLAq_on .hUlLAq_bar{background:var(--text-primary);will-change:transform;width:34px}.hUlLAq_on .hUlLAq_label{color:var(--text-primary)}.hUlLAq_tocList a:hover .hUlLAq_bar,.hUlLAq_tocList a:focus-visible .hUlLAq_bar{background:var(--neutral-500);width:38px}.hUlLAq_on a:hover .hUlLAq_bar,.hUlLAq_on a:focus-visible .hUlLAq_bar{background:var(--text-primary)}.hUlLAq_label{text-wrap:pretty;width:220px;font-family:var(--font-sans);color:var(--neutral-600);opacity:0;pointer-events:none;font-size:14px;line-height:1.4;transition:opacity .15s,transform .15s;position:absolute;left:44px;transform:translate(-4px)}.hUlLAq_tocList a:hover .hUlLAq_label,.hUlLAq_tocList a:focus-visible .hUlLAq_label{opacity:1;transform:translate(0)}@media (prefers-reduced-motion:reduce){.hUlLAq_bar,.hUlLAq_label{transition:none}}.hUlLAq_p{font:var(--type-body-lg);color:var(--neutral-600);margin:0 0 20px}.hUlLAq_h2{font:var(--type-display-5);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:44px 0 16px;scroll-margin-top:96px}.hUlLAq_h3{font-family:var(--font-sans);letter-spacing:-.5px;color:var(--text-primary);margin:36px 0 14px;scroll-margin-top:96px;font-size:18px;font-weight:500;line-height:1.3}.hUlLAq_list{flex-direction:column;gap:10px;margin:0 0 20px;padding-left:24px;display:flex}.hUlLAq_list li{font:var(--type-body-lg);color:var(--neutral-600)}.hUlLAq_list li::marker{color:var(--neutral-400)}.hUlLAq_p a,.hUlLAq_list a{color:var(--text-primary);text-underline-offset:3px;overflow-wrap:anywhere;font-weight:500;text-decoration:underline;text-decoration-thickness:1px}.hUlLAq_list a:hover{text-decoration-thickness:2px}.hUlLAq_list a:focus-visible{outline-offset:3px;border-radius:2px;outline:2px solid}.hUlLAq_ordered li::marker{font-variant-numeric:tabular-nums}.hUlLAq_quote{border-left:3px solid var(--surface-brand);margin:32px 0;padding:4px 0 4px 24px}.hUlLAq_quote p{font-family:var(--font-sans);font-size:var(--display-4);letter-spacing:-.5px;color:var(--text-primary);margin:0;line-height:1.4}.hUlLAq_cite{font-family:var(--font-sans);color:var(--neutral-500);margin-top:12px;font-size:14px;font-style:normal;font-weight:500;display:block}.hUlLAq_tableWrap{border:1px solid var(--neutral-200);border-radius:12px;margin:32px 0;overflow-x:auto}.hUlLAq_table{border-collapse:collapse;width:100%;font-family:var(--font-sans);font-size:15px;line-height:1.5}.hUlLAq_table:has(th:nth-child(3)){min-width:640px}.hUlLAq_tableWrap:focus-visible{outline:2px solid var(--surface-brand);outline-offset:2px}.hUlLAq_table th,.hUlLAq_table td{text-align:left;vertical-align:top;border-bottom:1px solid var(--neutral-200);padding:12px 16px}.hUlLAq_table thead th{color:var(--text-primary);background:var(--neutral-100);white-space:nowrap;font-weight:600}.hUlLAq_table tbody td{color:var(--neutral-600)}.hUlLAq_table tbody td:first-child{color:var(--text-primary);font-weight:500}.hUlLAq_table tbody tr:last-child td{border-bottom:none}@media (max-width:760px){.hUlLAq_title{font-size:var(--display-4)}}
.kGaWra_section{border-bottom:1px solid var(--neutral-100);padding:96px 0}.kGaWra_sectionCenter{text-align:center;flex-direction:column;align-items:center;display:flex}.kGaWra_heroGridWrap{isolation:isolate;border-bottom:none;position:relative;overflow:hidden}.kGaWra_heroGrid{background-image:linear-gradient(var(--neutral-200) 1px, transparent 1px), linear-gradient(90deg, var(--neutral-200) 1px, transparent 1px);opacity:.55;pointer-events:none;z-index:-1;background-position:50%;background-size:68px 68px;position:absolute;inset:-1px 0;-webkit-mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%);mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%)}.kGaWra_eyebrow{border:1px solid var(--neutral-200);font-family:var(--font-sans);letter-spacing:normal;text-transform:none;color:var(--text-primary);background:#fff;border-radius:13px;align-items:center;margin:0 0 16px;padding:5px 12px;font-size:13px;font-weight:500;line-height:16px;display:inline-flex;box-shadow:0 1px 2px #0d111708}.kGaWra_title{max-width:min(620px,100% - 48px);font:var(--type-display-2);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0}.kGaWra_titleSm{font-size:var(--display-4)}.kGaWra_lede{max-width:min(520px,100% - 48px);font:var(--type-body);color:var(--neutral-600);margin:20px 0 0}.kGaWra_actions{flex-wrap:wrap;justify-content:center;align-items:center;gap:16px;margin-top:32px;display:flex}.kGaWra_placeholder{background:var(--neutral-100);border:1px solid var(--neutral-200);border-radius:12px}.kGaWra_grid{gap:20px;display:grid}.kGaWra_logoRow{grid-template-columns:repeat(6,1fr)}.kGaWra_logoCell{height:72px}.kGaWra_cols4{grid-template-columns:repeat(4,1fr)}.kGaWra_cols3{grid-template-columns:repeat(3,1fr)}.kGaWra_cols2{grid-template-columns:repeat(2,1fr)}.kGaWra_stack{flex-direction:column;gap:20px;display:flex}@media (max-width:900px){.kGaWra_cols4,.kGaWra_cols3,.kGaWra_cols2{grid-template-columns:repeat(2,1fr)}.kGaWra_logoRow{grid-template-columns:repeat(3,1fr)}.kGaWra_title{font-size:var(--display-3)}}@media (max-width:560px){.kGaWra_cols4,.kGaWra_cols3,.kGaWra_cols2{grid-template-columns:1fr}}
.vkgtWW_section{--type-marketing-hero:500 clamp(2.75rem, 5.7vw, 4.75rem) / 1.04 var(--font-sans);--type-marketing-section:500 clamp(2rem, 3.35vw, 2.75rem) / 1.14 var(--font-sans);--type-marketing-metric:500 clamp(3.8rem, 6vw, 5rem) / 1 var(--font-sans);--type-marketing-label:400 .875rem / 1.5 var(--font-sans);border-inline:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);width:calc(100% - 48px);max-width:1200px;margin:0 auto;scroll-margin-top:80px}.vkgtWW_section h2{font:var(--type-marketing-section);letter-spacing:-.045em;color:var(--text-primary);margin:24px 0 0}.vkgtWW_section h2 span{color:#81838a}.vkgtWW_section p{font:var(--type-body-lg);color:var(--text-tertiary)}.vkgtWW_sectionIntro{padding:72px 56px 56px}.vkgtWW_sectionIntro h2{max-width:940px}.vkgtWW_kicker{font:var(--type-marketing-label);color:var(--marigold-700);background:var(--marigold-50);border-radius:5px;padding:3px 8px;display:inline-flex}.vkgtWW_textLink{font:var(--type-marketing-label);color:var(--text-primary);align-items:center;gap:10px;display:inline-flex}.vkgtWW_textLink:hover{text-underline-offset:5px;text-decoration:underline}.vkgtWW_sectionIntro .vkgtWW_textLink{margin-top:28px}.vkgtWW_contextSection{grid-template-columns:1fr 1fr;align-items:center;gap:80px;padding:80px 56px;display:grid}.vkgtWW_contextCopy p{max-width:370px;margin:24px 0}.vkgtWW_integrationGrid{grid-template-columns:repeat(3,1fr);gap:12px;display:grid}.vkgtWW_integrationGrid>div{min-height:110px;font:var(--type-marketing-label);color:#70737a;background:0 0;border:0;flex-direction:column;justify-content:center;align-items:center;gap:12px;display:flex}.vkgtWW_integrationGrid img{object-fit:contain}.vkgtWW_proofSection{background:#fff;padding:0}.vkgtWW_proofIntro{justify-content:space-between;align-items:flex-end;gap:32px;padding:72px 56px 48px;display:flex}.vkgtWW_proofGrid{border-top:1px solid var(--neutral-200);grid-template-columns:1fr 1fr;gap:0;margin-top:0;display:grid}.vkgtWW_proofCard{background:#fff;flex-direction:column;padding:44px 56px;display:flex}.vkgtWW_proofCard+.vkgtWW_proofCard{border-left:1px solid var(--neutral-200)}.vkgtWW_proofCard[data-brand=granola]{--customer-accent:#b2c248}.vkgtWW_proofCard[data-brand=omnea]{--customer-accent:#9ce6a5}.vkgtWW_customerLogo{color:#292929;background:currentColor;flex:none;transition:color .2s;display:block}.vkgtWW_granolaLogo{width:125px;height:27px;-webkit-mask:url("https://decimal.app/logos/granola.svg") 50%/contain no-repeat;mask:url("https://decimal.app/logos/granola.svg") 50%/contain no-repeat}.vkgtWW_omneaLogo{width:133px;height:54px;margin-block:-13.5px;-webkit-mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat;mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat}.vkgtWW_proofCard:hover .vkgtWW_customerLogo,.vkgtWW_proofCard:focus-visible .vkgtWW_customerLogo{color:var(--customer-accent)}.vkgtWW_proofCard:focus-visible{outline:2px solid var(--marigold-700);outline-offset:-3px}.vkgtWW_proofBrand{font:var(--type-display-3);letter-spacing:-.045em;justify-content:space-between;align-items:center;display:flex}.vkgtWW_proofBrand svg{color:#83868c}.vkgtWW_metric{font:var(--type-marketing-metric);letter-spacing:-.06em;margin:48px 0 12px}.vkgtWW_proofCard h3{font:var(--type-display-4);letter-spacing:-.03em;text-wrap:balance;max-width:390px;margin:0}.vkgtWW_proofCard p{max-width:320px;margin:22px 0 20px}.vkgtWW_proofLink{font:var(--type-marketing-label);align-items:center;gap:12px;margin-top:auto;padding-top:28px;display:flex}.vkgtWW_trustGrid{grid-template-columns:repeat(3,1fr);display:grid}.vkgtWW_trustGrid article{border-top:1px solid var(--neutral-200);padding:32px 32px 38px}.vkgtWW_trustGrid article:not(:nth-child(3n)){border-right:1px solid var(--neutral-200)}.vkgtWW_trustGrid article>svg{color:#7a7e86}.vkgtWW_trustGrid h3{font:var(--type-title)}.vkgtWW_trustGrid p{margin:0}.vkgtWW_brandButton{background:var(--action-primary);color:var(--text-primary);border:1px solid var(--marigold-400);font:var(--type-marketing-label);border-radius:8px;justify-content:center;align-items:center;gap:18px;padding:13px 18px;transition:background .2s,transform .2s;display:inline-flex;box-shadow:0 2px 3px #20202015,inset 0 1px #ffffff20}.vkgtWW_brandButton:hover{background:var(--marigold-400);transform:translateY(-1px)}@media (max-width:1000px){.vkgtWW_sectionIntro{padding:64px 32px}.vkgtWW_contextSection{gap:36px;padding:64px 32px}.vkgtWW_proofIntro{padding:64px 32px 48px}.vkgtWW_proofCard{padding:36px 32px}.vkgtWW_trustGrid article{padding:28px 24px}}@media (max-width:640px){.vkgtWW_sectionIntro{padding:52px 22px}.vkgtWW_section h2 br{display:none}.vkgtWW_contextSection,.vkgtWW_proofGrid,.vkgtWW_trustGrid{grid-template-columns:1fr}.vkgtWW_contextSection{gap:36px;padding:52px 22px}.vkgtWW_integrationGrid{gap:8px;transform:none}.vkgtWW_integrationGrid>div{min-height:90px}.vkgtWW_proofIntro{padding:52px 22px 32px}.vkgtWW_proofCard{padding:32px 22px}.vkgtWW_proofCard+.vkgtWW_proofCard{border-left:0;border-top:1px solid var(--neutral-200)}.vkgtWW_proofIntro{flex-direction:column;align-items:flex-start;gap:24px}.vkgtWW_proofGrid{margin-top:0}.vkgtWW_metric{margin-top:48px}.vkgtWW_trustGrid article:not(:nth-child(3n)){border-right:0}.vkgtWW_closing{padding-top:60px}.vkgtWW_closing h2 br{display:block}}@media (prefers-reduced-motion:reduce){.vkgtWW_proofCard,.vkgtWW_customerLogo,.vkgtWW_brandButton{transition:none}}.vkgtWW_contextSection{border-top:1px solid var(--neutral-200)}.vkgtWW_proofLink{color:var(--text-primary)}.vkgtWW_proofCard:hover .vkgtWW_proofLink{text-underline-offset:5px;text-decoration:underline}.vkgtWW_closing{isolation:isolate;border-color:var(--neutral-200);text-align:center;background:#fffefa;place-items:center;min-height:390px;padding:88px 32px;display:grid;position:relative;overflow:hidden}.vkgtWW_closing:before{content:"";z-index:-1;pointer-events:none;background:radial-gradient(65% 85% at 50% 115%,#ffe79970 0%,#fff4cf38 48%,#0000 78%);position:absolute;inset:0}.vkgtWW_closingContent{position:relative}.vkgtWW_closing h2{font:var(--type-marketing-hero);letter-spacing:-.045em;color:var(--text-primary);margin:0;font-size:clamp(38px,4.2vw,56px);font-weight:500;line-height:1.08}.vkgtWW_closingActions{justify-content:center;align-items:center;gap:12px;margin-top:32px;display:flex}.vkgtWW_closingActions .vkgtWW_brandButton,.vkgtWW_closingSecondary{border-radius:7px;min-height:42px;padding:10px 16px;font-size:13px;font-weight:500;line-height:20px}.vkgtWW_closingActions .vkgtWW_brandButton{box-shadow:none;gap:16px}.vkgtWW_closingSecondary{color:var(--text-primary);border:1px solid var(--neutral-200);background:#ffffffb3;justify-content:center;align-items:center;transition:background .2s,border-color .2s;display:inline-flex}.vkgtWW_closingSecondary:hover{border-color:var(--neutral-400);background:#fff}.vkgtWW_closingActions a:focus-visible{outline:2px solid var(--marigold-400);outline-offset:4px}@media (max-width:640px){.vkgtWW_closing{min-height:340px;padding:64px 20px}.vkgtWW_closing h2{font-size:36px}.vkgtWW_closingActions{flex-wrap:wrap;gap:10px}}@media (prefers-reduced-motion:reduce){.vkgtWW_closingSecondary{transition:none}}.vkgtWW_closing:after{content:"";z-index:-1;pointer-events:none;background-image:radial-gradient(circle,#c9950045 .7px,#0000 .85px);background-position:50%;background-size:12px 12px;position:absolute;inset:0}.vkgtWW_closing{border-bottom:0}
.q3dwyW_divider{width:100vw;transform:translateX(-50%) translateY(var(--snap-y,0px));z-index:3;height:33px;position:relative;left:50%}.q3dwyW_lineOnly{height:0}.q3dwyW_line{z-index:1;background:var(--neutral-200);height:1px;position:absolute;left:0;right:0}.q3dwyW_lineTop{top:0}.q3dwyW_lineBottom{bottom:0}.q3dwyW_rail{z-index:1;background:var(--neutral-200);width:1px;position:absolute;top:0;bottom:0}.q3dwyW_railLeft{left:max(24px,50vw - 600px)}.q3dwyW_railRight{right:max(24px,50vw - 600px)}.q3dwyW_cross{z-index:2;width:8px;height:8px;position:absolute;transform:translate(-.5px)}.q3dwyW_cross:before,.q3dwyW_cross:after{content:"";background:var(--neutral-300);position:absolute}.q3dwyW_cross:before{height:1px;top:50%;left:0;right:0;transform:translateY(-50%)}.q3dwyW_cross:after{width:1px;top:0;bottom:0;left:50%;transform:translate(-50%)}.q3dwyW_crossTL{margin-top:-3.5px;margin-left:-3.5px;top:0;left:max(24px,50vw - 600px)}.q3dwyW_crossTR{margin-top:-3.5px;margin-right:-3.5px;top:0;right:max(24px,50vw - 600px)}.q3dwyW_crossBL{margin-bottom:-3.5px;margin-left:-3.5px;bottom:0;left:max(24px,50vw - 600px)}.q3dwyW_crossBR{margin-bottom:-3.5px;margin-right:-3.5px;bottom:0;right:max(24px,50vw - 600px)}.q3dwyW_flowers{z-index:0;position:absolute;top:0;bottom:0}.q3dwyW_flowersLeft{background:url("https://decimal.app/divider-left-neutral-50.svg") 100%/auto 100% no-repeat;width:max(24px,50vw - 600px);left:0}.q3dwyW_flowersRight{background:url("https://decimal.app/divider-right-neutral-50.svg") 0/auto 100% no-repeat;width:max(24px,50vw - 600px);right:0}.q3dwyW_flowersCenter{background:url("https://decimal.app/divider-left-neutral-50.svg") 50%/auto 100% no-repeat;width:480px;left:50%;transform:translate(-50%)}
.WByaoa_filters{flex-wrap:wrap;justify-content:center;gap:8px;margin-bottom:40px;display:flex}.WByaoa_chip{border:1px solid var(--neutral-300);font:var(--type-label);letter-spacing:normal;text-transform:none;color:var(--neutral-600);cursor:pointer;background:#fff;border-radius:8px;padding:7px 14px;transition:color .15s,background .15s,border-color .15s}.WByaoa_chip:hover{border-color:var(--neutral-400);color:var(--text-primary)}.WByaoa_filtersRail{justify-content:flex-start;margin-bottom:0}.WByaoa_chipRail{background:var(--neutral-100);border-color:var(--neutral-200);color:var(--neutral-600);text-transform:none;letter-spacing:0;border-radius:0}.WByaoa_chipRail:hover{border-color:var(--neutral-300);color:var(--text-primary)}.WByaoa_chipActive,.WByaoa_chipActive:hover{background:var(--text-primary);border-color:var(--text-primary);color:#fff}.WByaoa_chipRail.WByaoa_chipActive,.WByaoa_chipRail.WByaoa_chipActive:hover{background:var(--text-primary);border-color:var(--text-primary);color:#fff;border-radius:0}
.c4gAUa_surface{border:1px solid var(--neutral-200);background-color:var(--neutral-50);width:100%;min-width:0;min-height:320px;font-family:var(--font-sans);background-image:url("https://decimal.app/support/storyboard-grid.png");background-position:50%;background-repeat:no-repeat;background-size:cover;flex-direction:column;justify-content:center;gap:12px;padding:24px;display:flex;position:relative;overflow:hidden}.c4gAUa_card{border:1px solid var(--neutral-200);background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 2px #0d11170a}.c4gAUa_ticketHead{align-items:center;gap:8px;display:flex}.c4gAUa_source{align-items:center;gap:6px;display:inline-flex}.c4gAUa_sourceName{color:var(--text-primary);font-size:13px;font-weight:600}.c4gAUa_dot{background:var(--neutral-300);border-radius:50%;width:3px;height:3px}.c4gAUa_meta{color:var(--neutral-400);font-size:12px}.c4gAUa_eyebrow{font-family:var(--font-sans);color:var(--neutral-400);font-size:11px;font-weight:500}.c4gAUa_answer{color:var(--text-secondary);margin:8px 0 0;font-size:14px;line-height:20px}.c4gAUa_cite{font-family:var(--font-mono);color:var(--text-primary);background:var(--neutral-100);border-radius:3px;padding:0 4px;font-size:12px}.c4gAUa_invRoot{letter-spacing:-.14px;background-image:url("https://decimal.app/support/storyboard-grid.png");background-position:50%;background-repeat:no-repeat;background-size:cover;height:320px;min-height:320px;padding:0;display:block}.c4gAUa_invReduced *,.c4gAUa_invReduced :before,.c4gAUa_invReduced :after{transition:none!important;animation:none!important}.c4gAUa_userBubble{box-sizing:border-box;color:var(--neutral-400);border:1px solid var(--neutral-200);white-space:nowrap;opacity:0;background:#fff;border-radius:4px;padding:9px 12px;font-size:12px;line-height:1.3;transition:opacity .5s cubic-bezier(.22,1,.36,1),transform .6s cubic-bezier(.22,1,.36,1);position:absolute;transform:translateY(-6px);box-shadow:0 1px 6px #0d111714}.c4gAUa_userBubble[data-show=true]{opacity:1;transform:translateY(0)}.c4gAUa_userBubble[data-settled=true]{transform:translateY(25px)}.c4gAUa_thinking,.c4gAUa_decimalLabel{opacity:0;align-items:center;gap:7px;transition:opacity .4s,transform .4s;display:inline-flex;position:absolute;transform:translateY(4px)}.c4gAUa_thinking{color:var(--neutral-600);white-space:nowrap;font-size:12px;font-weight:500}.c4gAUa_decimalLabel{gap:6px;height:14px;line-height:1}.c4gAUa_thinking[data-show=true],.c4gAUa_decimalLabel[data-show=true]{opacity:1;transform:none}.c4gAUa_thinkingGear{width:16px;height:16px;color:var(--neutral-600)}.c4gAUa_gearSpin{transform-box:fill-box;transform-origin:50%;animation:3.2s linear infinite c4gAUa_invSpin}@keyframes c4gAUa_invSpin{to{transform:rotate(360deg)}}.c4gAUa_toolStack{position:absolute}.c4gAUa_toolCard{box-sizing:border-box;transform-origin:top;will-change:transform, opacity;background:#fff;border-radius:8px;padding:11px;transition:opacity .55s cubic-bezier(.22,1,.36,1),transform .55s cubic-bezier(.22,1,.36,1);position:absolute;top:0;left:0;right:0;box-shadow:0 2px 12px #0d111714}.c4gAUa_toolCard[data-state=future]{opacity:0;z-index:1;transform:translateY(24px)scale(.96)}.c4gAUa_toolCard[data-state=front]{opacity:1;z-index:4;transform:none}.c4gAUa_toolCard[data-state=behind1]{opacity:1;z-index:3;transform:translateY(-8px)scale(.9)}.c4gAUa_toolCard[data-state=behind2]{opacity:1;z-index:2;transform:translateY(-13px)scale(.81)}.c4gAUa_toolCard[data-state=gone]{opacity:0;z-index:1;transform:translateY(-20px)scale(.96)}.c4gAUa_toolHead{align-items:center;gap:8px;margin-bottom:9px;display:flex}.c4gAUa_toolGear{width:15px;height:15px;color:var(--text-primary);flex:none}.c4gAUa_toolTitle{letter-spacing:-.1px;min-width:0;color:var(--neutral-400);white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:500;overflow:hidden}.c4gAUa_toolBox{background:var(--neutral-50);border-radius:6px;position:relative;overflow:hidden}.c4gAUa_toolBox:after{content:"";background:linear-gradient(to bottom, #fafafa00, var(--neutral-50));pointer-events:none;height:26px;position:absolute;bottom:0;left:0;right:0}.c4gAUa_toolBoxHead{border-bottom:1px solid var(--neutral-100);color:var(--neutral-400);align-items:center;gap:7px;padding:7px 10px;font-size:10.5px;font-weight:500;display:flex}.c4gAUa_toolBoxHead svg{width:12px;height:12px;color:var(--neutral-400);flex:none}.c4gAUa_toolList{padding:5px 0}.c4gAUa_row{opacity:0;transition:opacity .35s,transform .35s;transform:translateY(3px)}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row{opacity:1;transform:none}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:first-child{transition-delay:50ms}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:nth-child(2){transition-delay:.11s}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:nth-child(3){transition-delay:.17s}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:nth-child(4){transition-delay:.23s}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:nth-child(5){transition-delay:.29s}.c4gAUa_toolCard:not([data-state=future]) .c4gAUa_row:nth-child(6){transition-delay:.35s}.c4gAUa_logRow{font-family:var(--font-mono);color:var(--neutral-400);align-items:center;gap:9px;padding:2px 10px;font-size:9px;display:flex}.c4gAUa_logTime{color:var(--neutral-300);flex:none}.c4gAUa_logMsg{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.c4gAUa_lvl{flex:none;font-weight:400}.c4gAUa_lvlInfo,.c4gAUa_lvlWarn{color:var(--neutral-400)}.c4gAUa_lvlErr{color:#db3f36}.c4gAUa_fileRow{align-items:center;gap:7px;padding:3px 10px;font-size:10px;display:flex}.c4gAUa_fileRow svg{width:11px;height:11px;color:var(--neutral-400);flex:none}.c4gAUa_fileName{color:var(--neutral-400);flex:none;font-weight:400}.c4gAUa_fileLines{text-overflow:ellipsis;white-space:nowrap;color:var(--neutral-300);overflow:hidden}.c4gAUa_flagRow{align-items:center;gap:8px;padding:3px 10px;display:flex}.c4gAUa_flagName{min-width:0;font-family:var(--font-mono);letter-spacing:-.36px;color:var(--neutral-400);white-space:nowrap;text-overflow:ellipsis;flex:auto;font-size:9px;overflow:hidden}.c4gAUa_flagToggle{color:var(--neutral-400);background:#e8e8e8;border-radius:999px;flex:none;align-items:center;gap:4px;padding:2px 6px 2px 5px;font-size:8px;font-weight:500;display:inline-flex}.c4gAUa_flagToggle img{display:block}.c4gAUa_flagToggle[data-on=true]{color:#376b15;background:#cbe0c3}.c4gAUa_flagTags{color:#3d6a91;background:#dbe6f5;border-radius:999px;flex:none;padding:2px 6px;font-size:8px;font-weight:500}.c4gAUa_answerCard{box-sizing:border-box;z-index:5;border:1px solid var(--marigold-400);opacity:0;background:#fff;border-radius:4px;height:34.06%;padding:15px 12px;transition:opacity .6s cubic-bezier(.22,1,.36,1),transform .6s cubic-bezier(.22,1,.36,1);position:absolute;overflow:hidden;transform:translateY(12px);box-shadow:0 1px 6px #0d111714}.c4gAUa_answerCard:after{content:"";pointer-events:none;background:linear-gradient(#fff0,#fff);height:24px;position:absolute;bottom:0;left:0;right:0}.c4gAUa_answerCard[data-show=true]{opacity:1;transform:none}.c4gAUa_answerLine{letter-spacing:-.06px;color:var(--neutral-400);margin:0;font-size:12px;line-height:1.3}.c4gAUa_answerLine+.c4gAUa_answerLine{margin-top:6px}.c4gAUa_bar{background:#f2f2f2;border-radius:2px;height:11px;display:block}.c4gAUa_bar1{width:calc(100% - 19px);margin-top:12px}.c4gAUa_bar2{width:calc(100% - 18px);margin-top:7px;margin-left:18px}.c4gAUa_resetting .c4gAUa_scene,.c4gAUa_resetting .c4gAUa_scene *,.c4gAUa_resetting .c4gAUa_scene :before,.c4gAUa_resetting .c4gAUa_scene :after,.c4gAUa_resetting .c4gAUa_evScene,.c4gAUa_resetting .c4gAUa_evScene *,.c4gAUa_resetting .c4gAUa_evScene :before,.c4gAUa_resetting .c4gAUa_evScene :after,.c4gAUa_reduced *,.c4gAUa_reduced :before,.c4gAUa_reduced :after{transition:none!important;animation:none!important}.c4gAUa_surface.c4gAUa_evRoot{height:320px;min-height:320px;padding:0;display:block}.c4gAUa_decimalLabel{opacity:0;align-items:center;gap:6px;height:14px;line-height:1;transition:opacity .4s,transform .4s;display:inline-flex;position:absolute;transform:translateY(4px)}.c4gAUa_decimalLabel[data-show=true]{opacity:1;transform:none}.c4gAUa_decimalName{color:var(--text-secondary);font-size:12px;font-weight:500}.c4gAUa_internalPill{box-sizing:border-box;height:14px;color:var(--marigold-400);background:var(--marigold-50);border:1px solid var(--marigold-400);border-radius:999px;align-items:center;padding:0 7px;font-size:9px;font-weight:500;line-height:1;display:inline-flex}.c4gAUa_evScene{transform-origin:50% 45%;opacity:1;transition:transform .55s var(--ease-reveal), opacity .45s ease;position:absolute;inset:0;transform:scale(1)}.c4gAUa_evScene[data-exiting=true]{opacity:0;transition:transform .5s cubic-bezier(.4,0,1,1),opacity .5s;transform:scale(.96)}.c4gAUa_evLift{z-index:2;transition:transform .6s cubic-bezier(.22,1,.36,1);position:absolute;inset:0;transform:translateY(0)}.c4gAUa_evLift[data-lifted=true]{transform:translateY(-15px)}.c4gAUa_evCard{box-sizing:border-box;border:1px solid var(--marigold-400);opacity:0;background:#fff;border-radius:4px;height:92px;transition:opacity .55s cubic-bezier(.22,1,.36,1),transform .55s cubic-bezier(.22,1,.36,1);position:absolute;overflow:hidden;transform:translateY(8px);box-shadow:0 1px 6px #0d111714}.c4gAUa_evCard[data-show=true]{opacity:1;transform:none}.c4gAUa_evCard:before,.c4gAUa_evCard:after{content:"";z-index:1;pointer-events:none;position:absolute;left:0;right:0}.c4gAUa_evCard:before{background:linear-gradient(#fff,#fff0);height:16px;top:0}.c4gAUa_evCard:after{background:linear-gradient(#fff0,#fff);height:22px;bottom:0}.c4gAUa_evScroll{position:absolute;top:0;left:12px;right:12px}.c4gAUa_evBlock{box-sizing:border-box;height:92px;padding-top:16px}.c4gAUa_evLine{letter-spacing:-.06px;color:var(--neutral-400);margin:0;font-size:12px;line-height:1.3}.c4gAUa_evLine+.c4gAUa_evLine{margin-top:12px}.c4gAUa_evPill{font-family:var(--font-mono);letter-spacing:-.48px;color:#686868;background:var(--neutral-200);white-space:nowrap;border-radius:4px;padding:2px 4px;font-size:12px;line-height:1;display:inline-block}.c4gAUa_evBar{background:var(--neutral-100);border-radius:2px;width:94%;height:11px;margin-top:12px;display:block}.c4gAUa_evSeal{z-index:3;width:38px;height:38px;color:var(--marigold-400);transform-origin:50%;opacity:0;transition:opacity .3s,transform .45s cubic-bezier(.34,1.56,.64,1);position:absolute;transform:scale(.4)}.c4gAUa_evSeal svg{filter:drop-shadow(0 1px 2px #0d11172e);width:100%;height:100%;display:block}.c4gAUa_evSeal[data-show=true]{opacity:1;transform:none}.c4gAUa_evCheck{stroke-dasharray:16;stroke-dashoffset:16px;transition:stroke-dashoffset .35s .18s}.c4gAUa_evCheckDrawn{stroke-dashoffset:0}.c4gAUa_evTree{z-index:0;pointer-events:none;width:100%;height:100%;position:absolute;inset:0;overflow:visible}.c4gAUa_evTree path{fill:none;stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke;stroke-dasharray:1;stroke-dashoffset:1px}.c4gAUa_evStem{transition:stroke-dashoffset .35s}.c4gAUa_evBranch{transition:stroke-dashoffset .5s .28s}.c4gAUa_evTree path[data-show=true]{stroke-dashoffset:0}.c4gAUa_evSource{box-sizing:border-box;z-index:1;border:1px solid var(--neutral-200);opacity:0;background:#fff;border-radius:4px;height:171px;transition:opacity .5s cubic-bezier(.22,1,.36,1),transform .5s cubic-bezier(.22,1,.36,1);position:absolute;transform:translateY(12px);box-shadow:0 1px 2px #0d11170a}.c4gAUa_evSource[data-show=true]{opacity:1;transform:none}.c4gAUa_evSourceHead{align-items:center;gap:8px;display:flex;position:absolute;top:12px;left:12px;right:12px}.c4gAUa_evSourceIcon{flex:none;width:18px;height:18px}.c4gAUa_evSourceIcon svg{width:100%;height:100%;display:block}.c4gAUa_evSourceName{color:var(--text-tertiary);font-size:10.5px;font-weight:500}.c4gAUa_evSrcBar{background:var(--neutral-100);border-radius:2px;height:8.25px;position:absolute}.c4gAUa_roster{border:1px solid var(--neutral-200);background:#fff;border-radius:12px;margin:0;padding:0;list-style:none;overflow:hidden;box-shadow:0 1px 2px #0d11170a}.c4gAUa_rosterRow{align-items:center;gap:10px;padding:11px 14px;display:flex}.c4gAUa_rosterRow+.c4gAUa_rosterRow{border-top:1px solid var(--neutral-200)}.c4gAUa_avatar{background:var(--neutral-100);border:1px solid var(--neutral-200);width:24px;height:24px;color:var(--text-secondary);border-radius:50%;flex:none;place-items:center;font-size:11px;font-weight:600;display:grid}.c4gAUa_rosterText{align-items:baseline;gap:7px;min-width:0;display:flex}.c4gAUa_rosterLabel{color:var(--text-primary);font-size:13px;font-weight:600}.c4gAUa_rosterMeta{color:var(--neutral-400);font-size:12px}.c4gAUa_viewing{color:var(--text-secondary);align-items:center;gap:6px;margin-left:auto;font-size:11px;font-weight:500;display:inline-flex}.c4gAUa_viewingMark{background:var(--marigold-400);width:16px;height:16px;color:var(--text-primary);border-radius:50%;place-items:center;display:grid}.c4gAUa_glUser,.c4gAUa_glReplyGroup{opacity:0;transition:top .6s var(--ease-reveal), opacity .5s var(--ease-reveal), transform .5s var(--ease-reveal);position:absolute;transform:translateY(6px)scale(.96)}.c4gAUa_glUser[data-show=true],.c4gAUa_glReplyGroup[data-show=true]{opacity:1;transform:none}.c4gAUa_glUser{align-items:center;gap:8px;display:flex}.c4gAUa_glAvatar{border:1px solid var(--neutral-300);object-fit:cover;border-radius:50%;flex:none;width:32px;height:32px}.c4gAUa_glBubble{white-space:nowrap;border:1px solid var(--neutral-200);color:var(--neutral-400);background:#fff;border-radius:4px;flex:none;padding:8px 12px;font-size:12px;line-height:1.05}.c4gAUa_glLabel{align-items:center;gap:6px;height:14px;line-height:1;display:flex}.c4gAUa_glLabel .c4gAUa_internalPill{font-size:8px}.c4gAUa_glCard{box-sizing:border-box;border:1px solid var(--marigold-400);letter-spacing:-.06px;color:var(--neutral-400);background:#fff;border-radius:4px;padding:12px;font-size:12px;line-height:1.3}.c4gAUa_glCard p{margin:0}.c4gAUa_glCard p+p{margin-top:2px}.c4gAUa_glGap{margin-top:8px}.c4gAUa_glSlot{opacity:0;transition:grid-template-rows .5s var(--ease-reveal), opacity .45s var(--ease-reveal);grid-template-rows:0fr;display:grid}.c4gAUa_glSlot[data-show=true]{opacity:1;grid-template-rows:1fr}.c4gAUa_glSlotInner{min-height:0;overflow:hidden}@media (max-width:760px){.c4gAUa_surface{padding:18px}}
.xgPmsG_page{background:#fff}.xgPmsG_sec{--grid-rule-reach:clamp(20px, 3vw, 52px);padding:96px var(--grid-rule-reach)}.xgPmsG_reveal{opacity:1}@media (prefers-reduced-motion:no-preference){.xgPmsG_reveal{animation:linear both xgPmsG_revealUp;animation-timeline:view();animation-range:entry entry 75%}}@keyframes xgPmsG_revealUp{0%{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}.xgPmsG_hero{text-align:center;flex-direction:column;align-items:center;padding:120px 0 76px;display:flex;position:relative;overflow:hidden}.xgPmsG_heroGrid{background-image:linear-gradient(var(--neutral-200) 1px, transparent 1px), linear-gradient(90deg, var(--neutral-200) 1px, transparent 1px);opacity:.55;pointer-events:none;z-index:0;background-position:50%;background-size:68px 68px;position:absolute;inset:-1px 0;-webkit-mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%);mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%)}.xgPmsG_heroInner{z-index:1;flex-direction:column;align-items:center;display:flex;position:relative}.xgPmsG_heroTitle{max-width:min(760px,100% - 48px);font-family:var(--font-sans);font-weight:500;font-size:var(--display-1);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:22px 0 0;line-height:1.04}.xgPmsG_muted{color:var(--neutral-400)}.xgPmsG_heroLede{max-width:min(560px,100% - 48px);font:var(--type-body);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:22px 0 0}.xgPmsG_whyCols{grid-template-columns:1fr 1fr;gap:48px;margin-top:16px;display:grid}.xgPmsG_whyCols .xgPmsG_prose+.xgPmsG_prose{margin-top:0}.xgPmsG_splitTitle{font-family:var(--font-sans);font-weight:500;font-size:var(--display-4);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0;line-height:1.1}.xgPmsG_splitKicker{max-width:460px;font:var(--type-body);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:16px 0 0}.xgPmsG_prose{max-width:620px;font:var(--type-body);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:0}.xgPmsG_prose+.xgPmsG_prose{margin-top:20px}.xgPmsG_prose b{color:var(--text-primary);font-weight:500}.xgPmsG_split{grid-template-columns:1fr 1fr;align-items:center;gap:48px;padding-top:0;padding-bottom:0;display:grid}.xgPmsG_frameLift{z-index:20}.xgPmsG_instRow{border-left:1px solid var(--neutral-200);grid-template-columns:1fr 1fr;grid-auto-rows:1fr;margin-right:calc(-1*clamp(20px,3vw,52px));display:grid;position:relative}.xgPmsG_instNodes{z-index:2;pointer-events:none;position:absolute;inset:0}.xgPmsG_node{width:9px;height:9px;color:var(--neutral-300);z-index:4;line-height:0;display:block;position:absolute}.xgPmsG_node svg{overflow:visible}.xgPmsG_instCard{border-right:1px solid var(--neutral-200);flex-direction:column;min-height:236px;padding:30px;display:flex}.xgPmsG_instCard:nth-child(-n+2){border-bottom:1px solid var(--neutral-200)}.xgPmsG_instLogo{align-items:center;height:116px;display:flex}.xgPmsG_instLogo img{object-fit:contain;filter:grayscale();opacity:.55;width:auto;max-width:176px;height:auto;max-height:52px;transition:filter .2s,opacity .2s}.xgPmsG_instLogo img.xgPmsG_instLogoLg{max-width:176px;max-height:104px}.xgPmsG_instLogo img.xgPmsG_instLogoShift{margin-left:-8px}.xgPmsG_instCard:hover .xgPmsG_instLogo img{filter:grayscale(0);opacity:1}.xgPmsG_instText{flex:none}.xgPmsG_instMeta{letter-spacing:var(--tracking-body);color:var(--neutral-500);margin:0;font-size:13px;font-weight:500}.xgPmsG_instDesc{font:var(--type-small);letter-spacing:var(--tracking-body);color:var(--neutral-600);margin:6px 0 0}.xgPmsG_angelGrid{grid-template-columns:repeat(4,1fr);gap:40px 24px;margin-top:48px;display:grid}.xgPmsG_angel{text-align:left;align-items:center;gap:6px;display:flex}.xgPmsG_angelMeta{flex-direction:column;align-items:flex-start;display:flex}.xgPmsG_angelName{font-family:var(--font-sans);color:var(--text-secondary);margin:0;font-size:18px;font-weight:500;line-height:24px}.xgPmsG_angelRole{font:var(--type-body);color:var(--text-tertiary);margin:0}.xgPmsG_ctaButtons{margin-top:40px}.xgPmsG_statement{text-align:center;max-width:860px;font-family:var(--font-sans);font-weight:500;font-size:var(--display-2);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0 auto;line-height:1.12}@media (max-width:900px){.xgPmsG_whyCols{grid-template-columns:1fr;gap:20px}.xgPmsG_split{grid-template-columns:1fr;gap:32px}.xgPmsG_instRow{margin-right:0}.xgPmsG_instCard{min-height:200px}.xgPmsG_angelGrid{grid-template-columns:repeat(2,1fr)}}@media (max-width:560px){.xgPmsG_workedRow{gap:28px}}.xgPmsG_fundingLink{color:var(--text-primary);font:var(--type-small);text-underline-offset:4px;margin-top:24px;font-weight:500;display:inline-block}.xgPmsG_founderGrid{border-top:1px solid var(--neutral-200);grid-template-columns:repeat(2,minmax(0,1fr));gap:48px;margin-top:40px;display:grid}.xgPmsG_founder{padding-top:32px}.xgPmsG_founderName{letter-spacing:var(--tracking-body);color:var(--text-primary);margin:0;font-size:24px;font-weight:500;line-height:1.25}.xgPmsG_founderRole{font:var(--type-small);color:var(--text-secondary);margin:8px 0 20px}.xgPmsG_teamIntro{margin-top:64px}@media (max-width:900px){.xgPmsG_splitLeft{padding-top:48px}.xgPmsG_founderGrid{grid-template-columns:1fr;gap:32px}}
.a9umdW_hero{color:#fffefa;background:#0d1117;min-height:clamp(640px,51.4vw,800px);display:flex;position:relative;overflow:hidden}.a9umdW_heroMedia{position:absolute;inset:0}.a9umdW_photo{object-fit:cover;object-position:center bottom}.a9umdW_hero:before{content:"";z-index:1;background:linear-gradient(90deg,#0d111747,#0000 75%),linear-gradient(#0d11171f 0%,#0d11174d 25%,#0d1117b3 55%,#0d1117f5 100%);position:absolute;inset:0}.a9umdW_heroInner{z-index:2;flex-direction:column;flex:1;justify-content:flex-end;align-items:flex-start;width:100%;max-width:1248px;margin:0 auto;padding:240px 24px 64px;display:flex;position:relative}.a9umdW_heroLogo{background:#fffefa;flex-shrink:0;height:28px;margin-bottom:24px;display:block;-webkit-mask-position:0;mask-position:0;-webkit-mask-size:contain;mask-size:contain;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}.a9umdW_hero .a9umdW_title{max-width:760px;font:var(--type-page-heading);letter-spacing:-.025em;text-wrap:balance;color:#fffefa;margin:0}.a9umdW_stats{grid-template-columns:repeat(3,minmax(0,1fr));gap:64px;width:100%;margin-top:72px;display:grid}.a9umdW_stats .a9umdW_stat strong{font:var(--type-page-heading)}.a9umdW_stats .a9umdW_stat span{color:var(--neutral-300);max-width:32ch;font:var(--type-body-lg)}.a9umdW_stat{flex-direction:column;gap:8px;min-width:0;display:flex}.a9umdW_stat strong{font:500 44px / 1 var(--font-sans);letter-spacing:-.02em;font-variant-numeric:tabular-nums}.a9umdW_stat span{max-width:24ch;font:var(--type-small)}.a9umdW_story{grid-template-columns:minmax(0,1fr);justify-items:center;padding:72px 0;display:grid}.a9umdW_storyVideo{grid-template-columns:minmax(0,7fr) minmax(0,5fr);place-items:center stretch;gap:56px}.a9umdW_player{aspect-ratio:16/9;border:1px solid var(--neutral-200);background:#0d1117;border-radius:12px;position:relative;overflow:hidden}.a9umdW_video{border:0;width:100%;height:100%;position:absolute;inset:0}.a9umdW_video:focus,.a9umdW_video:focus-visible{outline:none}.a9umdW_shell{position:relative}.a9umdW_article{grid-template-columns:minmax(0,1fr);justify-items:center;gap:64px;padding-top:72px;display:grid}.a9umdW_withFacts{grid-template-columns:minmax(0,1fr) 300px;place-items:start stretch}.a9umdW_body{min-width:0}.a9umdW_body>:first-child{margin-top:0}.a9umdW_facts{position:sticky;top:88px}.a9umdW_share{color:var(--neutral-500);gap:18px;margin-bottom:28px;display:flex}.a9umdW_share a{line-height:0;display:inline-flex}.a9umdW_share a:hover{color:var(--text-primary)}.a9umdW_factList{flex-direction:column;gap:22px;margin:0;display:flex}.a9umdW_fact{flex-direction:column;gap:6px;display:flex}.a9umdW_fact dt{font:500 13px / 18px var(--font-sans);color:var(--text-primary)}.a9umdW_fact dd{font:400 14px / 20px var(--font-sans);color:var(--neutral-500);margin:0}.a9umdW_fact a{text-underline-offset:3px;text-decoration:underline}.a9umdW_fact a:hover{color:var(--text-primary)}.a9umdW_related{padding-top:64px}.a9umdW_relatedTitle{font:var(--type-display-3);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0 0 32px}.a9umdW_relatedGrid{border-top:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);grid-template-columns:repeat(3,minmax(0,1fr));display:grid}.a9umdW_relCard{border-right:1px solid var(--neutral-200);flex-direction:column;gap:18px;min-width:0;padding:32px 28px;display:flex}.a9umdW_relCard:last-child{border-right:0}.a9umdW_relTop{font:var(--type-small);justify-content:space-between;gap:12px;display:flex}.a9umdW_relCompany{color:var(--text-primary);font-weight:500}.a9umdW_relIndustry{color:var(--neutral-500)}.a9umdW_relCard .a9umdW_stat strong{color:var(--text-primary);font-size:36px}.a9umdW_relCard .a9umdW_stat span{color:var(--neutral-600)}.a9umdW_relLink{font:500 12px / 16px var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--marigold-600);align-items:center;gap:7px;transition:color .15s;display:inline-flex}.a9umdW_relCard:hover .a9umdW_relLink{color:var(--marigold-900)}@media (max-width:1000px){.a9umdW_withFacts{grid-template-columns:minmax(0,1fr);gap:40px}.a9umdW_facts{justify-self:center;width:100%;max-width:680px;position:static}}@media (max-width:760px){.a9umdW_hero{min-height:0}.a9umdW_heroMedia{height:360px;bottom:auto}.a9umdW_photo{object-position:center 65%}.a9umdW_heroInner{padding:240px 24px 40px}.a9umdW_heroLogo{height:24px;margin-bottom:20px}.a9umdW_hero:before{background:linear-gradient(#0d111714 0%,#0d11174d 45%,#0d1117d9 72%,#0d1117 100%);height:360px;bottom:auto}.a9umdW_hero .a9umdW_title{text-wrap:pretty;max-width:none}.a9umdW_stats{grid-template-columns:minmax(0,1fr);gap:28px;margin-top:40px}.a9umdW_stat strong{font-size:32px}.a9umdW_story{padding:48px 0}.a9umdW_storyVideo{grid-template-columns:minmax(0,1fr);gap:32px}.a9umdW_article{padding-top:48px}.a9umdW_relatedGrid{grid-template-columns:minmax(0,1fr)}.a9umdW_relCard{border-right:0;border-bottom:1px solid var(--neutral-200)}.a9umdW_relCard:last-child{border-bottom:0}}@media (prefers-reduced-motion:reduce){.a9umdW_relLink{transition:none}}
.pF4Thq_filtersBand{padding:16px 12px}.pF4Thq_section{padding:72px 0}.pF4Thq_grid{grid-template-columns:repeat(3,1fr);margin:0;display:grid;position:relative}.pF4Thq_grid:before{content:"";border-top:1px solid var(--neutral-200);border-left:1px solid var(--neutral-200);pointer-events:none;z-index:2;position:absolute;inset:0}.pF4Thq_card{border-right:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);background:#fff;flex-direction:column;min-height:220px;padding:12px;text-decoration:none;transition:background-color .15s;display:flex;position:relative}.pF4Thq_cardLink:hover{background-color:var(--neutral-100)}.pF4Thq_filler{pointer-events:none}.pF4Thq_nodes{z-index:3;pointer-events:none;position:absolute;inset:0}.pF4Thq_node{width:9px;height:9px;color:var(--neutral-300);line-height:0;display:block;position:absolute}.pF4Thq_cardTop{justify-content:space-between;align-items:center;gap:12px;display:flex}.pF4Thq_name,.pF4Thq_category{font-family:var(--font-sans);letter-spacing:var(--tracking-body);text-transform:none;font-size:13px}.pF4Thq_name{color:var(--neutral-700,#3d434d);font-weight:550}.pF4Thq_category{color:var(--neutral-500);font-weight:500}.pF4Thq_logoWrap{justify-content:center;align-items:center;display:flex;position:absolute;inset:12px}.pF4Thq_logo{filter:brightness(0);opacity:.88;transition:opacity .15s;display:block}.pF4Thq_omnea{aspect-ratio:298/122;opacity:.88;background:#000;height:50px;transition:opacity .15s;display:block;-webkit-mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat;mask:url("https://decimal.app/logos/omnea-mask.png") 50%/contain no-repeat}.pF4Thq_cardLink:hover .pF4Thq_logo,.pF4Thq_cardLink:hover .pF4Thq_omnea{opacity:1}.pF4Thq_caseStudy{font-family:var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--marigold-600);pointer-events:none;justify-content:center;align-items:center;gap:7px;font-size:12px;font-weight:500;transition:color .15s;display:inline-flex;position:absolute;top:calc(50% + 28px);left:0;right:0}.pF4Thq_cardLink:hover .pF4Thq_caseStudy{color:var(--marigold-900)}.pF4Thq_caseArrow{transition:transform .15s}.pF4Thq_cardLink:hover .pF4Thq_caseArrow{transform:translate(2px)}@media (max-width:900px){.pF4Thq_grid{grid-template-columns:repeat(2,1fr)}.pF4Thq_nodes{display:none}}@media (max-width:560px){.pF4Thq_grid{grid-template-columns:1fr}}
.Pw2qUq_surface{--ease-reveal:cubic-bezier(.22, 1, .36, 1);--ease-pop:cubic-bezier(.34, 1.56, .64, 1);--ease-fade:ease;border:1px solid var(--neutral-200);background-color:var(--neutral-50);background-image:radial-gradient(var(--neutral-200) 1px, transparent 1px);width:100%;min-width:0;min-height:320px;font-family:var(--font-sans);background-position:-1px -1px;background-size:18px 18px;flex-direction:column;justify-content:center;gap:12px;padding:24px;display:flex;position:relative;overflow:hidden}.Pw2qUq_gridBg{background-image:url("https://decimal.app/mock/engineering-grid-bg.png");background-position:50%;background-repeat:no-repeat;background-size:cover}.Pw2qUq_reduced *,.Pw2qUq_reduced :before,.Pw2qUq_reduced :after{transition:none!important;animation:none!important}.Pw2qUq_card{border:1px solid var(--neutral-200);background:#fff;border-radius:12px;padding:16px;box-shadow:0 1px 2px #0d11170a}.Pw2qUq_eyebrow{font-family:var(--font-sans);color:var(--neutral-400);font-size:11px;font-weight:500}.Pw2qUq_triageSurface{}.Pw2qUq_triageList{flex-direction:column;display:flex}.Pw2qUq_tRow{--row-delay:0s;border:1px solid var(--neutral-200);height:32px;transition:border-color .5s var(--ease-reveal);background:#fff;border-radius:4px;align-items:center;gap:8px;padding:0 8px 0 10px;display:flex}.Pw2qUq_tRow[data-revealed=true]{transition:border-color .5s var(--ease-reveal) var(--row-delay)}.Pw2qUq_tRow+.Pw2qUq_tRow{margin-top:14px}.Pw2qUq_tRow:nth-child(5),.Pw2qUq_tRow:nth-child(6){margin-top:19px}.Pw2qUq_tRow[data-status=resolved][data-revealed=true]{border-color:#cbe0c3}.Pw2qUq_tRow[data-status=review][data-revealed=true]{border-color:#feecc3}.Pw2qUq_tRow[data-status=review]{--row-delay:.75s}.Pw2qUq_tPrio{flex:none;display:inline-flex}.Pw2qUq_tCode{width:36px;font-family:var(--font-mono);color:var(--neutral-400);flex:none;font-size:12px;font-weight:400;line-height:18px}.Pw2qUq_tTitle{min-width:0;font-family:var(--font-sans);color:var(--neutral-500);white-space:nowrap;text-overflow:ellipsis;flex:1;font-size:12px;font-weight:400;line-height:18px;overflow:hidden}.Pw2qUq_tPill{height:20px;font-family:var(--font-sans);white-space:nowrap;opacity:0;transition:opacity .5s var(--ease-reveal), transform .5s var(--ease-reveal);border-radius:12px;flex:none;align-items:center;gap:4px;padding:0 8px;font-size:12px;font-weight:400;line-height:1;display:inline-flex;transform:translateY(4px)}.Pw2qUq_tPill[data-revealed=true]{opacity:1;transition:opacity .5s var(--ease-reveal) var(--row-delay), transform .5s var(--ease-reveal) var(--row-delay);transform:none}.Pw2qUq_tRow[data-status=resolved] .Pw2qUq_tPill{color:#376b15;background:#cbe0c3}.Pw2qUq_tRow[data-status=review] .Pw2qUq_tPill{color:#826800;background:#feecc3}.Pw2qUq_noteRoot{align-items:center}.Pw2qUq_noteReduced *,.Pw2qUq_noteReduced :before,.Pw2qUq_noteReduced :after{transition:none!important;animation:none!important}.Pw2qUq_note{flex-direction:column;gap:10px;width:100%;max-width:380px;display:flex}.Pw2qUq_noteLabel{opacity:0;height:14px;transition:opacity .55s var(--ease-reveal), transform .55s var(--ease-reveal);align-items:center;gap:6px;line-height:1;display:inline-flex;transform:translateY(4px)}.Pw2qUq_noteLabel[data-show=true]{opacity:1;transform:none}.Pw2qUq_noteName{letter-spacing:-.06px;color:var(--text-secondary);font-size:12px;font-weight:500}.Pw2qUq_internalPill{box-sizing:border-box;height:14px;color:var(--marigold-400);background:var(--marigold-50);border:1px solid var(--marigold-400);border-radius:37px;align-items:center;padding:0 6px;font-size:8px;font-weight:500;line-height:1;display:inline-flex}.Pw2qUq_findCard{box-sizing:border-box;border:1px solid var(--marigold-400);opacity:0;width:100%;transition:opacity .55s var(--ease-reveal), transform .55s var(--ease-reveal);background:#fff;border-radius:4px;padding:12px;transform:translateY(6px);box-shadow:0 .77px 6.13px #00000014}.Pw2qUq_findCard[data-show=true]{opacity:1;transform:none}.Pw2qUq_findCardText{letter-spacing:-.06px;color:var(--neutral-400);margin:0;font-size:12px;font-weight:400;line-height:15.6px}.Pw2qUq_codeTag2{font-family:var(--font-mono);letter-spacing:-.48px;color:#686868;background:var(--neutral-200);white-space:nowrap;border-radius:4px;padding:1px 4px;font-size:12px;line-height:15.6px}.Pw2qUq_surface.Pw2qUq_pfRoot{--ease-reveal:cubic-bezier(.22, 1, .36, 1);--ease-exit:cubic-bezier(.4, 0, 1, 1);--dur-reveal:.5s;--dur-meta:.35s;height:320px;min-height:320px;padding:0;display:block}.Pw2qUq_reveal{box-sizing:border-box;opacity:0;transition:opacity var(--dur-reveal) var(--ease-reveal), transform var(--dur-reveal) var(--ease-reveal);will-change:transform, opacity;position:absolute;transform:translateY(8px)}.Pw2qUq_reveal[data-show=true]{opacity:1;transform:none}.Pw2qUq_d60{transition-delay:60ms}.Pw2qUq_d120{transition-delay:.12s}.Pw2qUq_swap{opacity:1;transition:opacity var(--dur-reveal) var(--ease-reveal);will-change:opacity}.Pw2qUq_pfRoot[data-content=out] .Pw2qUq_swap{opacity:0;transition:opacity var(--dur-meta) var(--ease-exit)}.Pw2qUq_pfTicket{border:1px solid var(--neutral-200);background:#fff;border-radius:4px;align-items:center;padding-left:10px;display:flex;box-shadow:1px 1px 4px #c4c4c466}.Pw2qUq_pfPrio{flex:none;display:inline-flex}.Pw2qUq_pfTicketId{width:36px;font-family:var(--font-mono);color:var(--neutral-400);flex:none;margin-left:8px;font-size:12px;font-weight:400;line-height:18px}.Pw2qUq_pfTicketTitle{min-width:0;font-family:var(--font-sans);color:var(--text-tertiary);white-space:nowrap;text-overflow:ellipsis;flex:1;margin-left:8px;font-size:12px;font-weight:400;line-height:18px;overflow:hidden}.Pw2qUq_pfAvatar{border:1px solid var(--neutral-300);border-radius:50%;overflow:hidden;box-shadow:0 .5px 2px #0000001f}.Pw2qUq_pfAvatar img{object-fit:cover;width:100%;height:100%;display:block}.Pw2qUq_pfBubble{border:1px solid var(--neutral-200);min-height:29px;transition:opacity var(--dur-reveal) var(--ease-reveal), transform var(--dur-reveal) var(--ease-reveal), width var(--dur-reveal) var(--ease-reveal);background:#fff;border-radius:4px;align-items:center;padding:0 12px;display:flex;box-shadow:0 .77px 6.13px #00000014}.Pw2qUq_pfBubbleText{letter-spacing:-.06px;color:var(--neutral-400);white-space:nowrap;font-size:12px;line-height:16px}.Pw2qUq_pfMeasure{visibility:hidden;pointer-events:none;white-space:nowrap;font-family:var(--font-sans);letter-spacing:-.06px;font-size:12px;line-height:16px;position:absolute;top:0;left:-9999px}.Pw2qUq_pfByline{align-items:center;gap:6px;height:14px;display:inline-flex}.Pw2qUq_pfBylineName{letter-spacing:-.06px;color:var(--text-secondary);font-size:12px;font-weight:500;line-height:12.26px}.Pw2qUq_pfInternalPill{box-sizing:border-box;height:14px;color:var(--marigold-400);background:var(--marigold-50);border:1px solid var(--marigold-400);border-radius:999px;justify-content:center;align-items:center;padding:0 6px;font-size:8px;font-weight:500;line-height:1;display:inline-flex}.Pw2qUq_pfCard{border:1px solid var(--marigold-400);background:#fff;border-radius:4px;overflow:hidden;box-shadow:0 .77px 6.13px #00000014}.Pw2qUq_pfCardLine{letter-spacing:-.06px;color:var(--neutral-400);margin:0;font-size:12px;line-height:12.26px}.Pw2qUq_pfCardDetail{line-height:15.6px}.Pw2qUq_pfBar{background:var(--neutral-100);border-radius:2px;height:11px}.Pw2qUq_pfCardFade{background:linear-gradient(180deg, #fafafa00 0%, var(--neutral-50) 100%);pointer-events:none;height:24px;position:absolute;top:85px;left:0;right:0}@media (max-width:760px){.Pw2qUq_surface{padding:18px}}
.gNeX-G_hero{max-width:1248px;margin:0 auto;padding:0 24px;position:relative}.gNeX-G_frame{border-left:1px solid var(--neutral-200);border-right:1px solid var(--neutral-200);pointer-events:none;z-index:2;position:absolute;inset:0 24px}.gNeX-G_textBlock{z-index:1;text-align:center;flex-direction:column;align-items:center;padding-top:56px;display:flex;position:relative}.gNeX-G_headline{max-width:760px;font:var(--type-display-1);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:16px 0 0}.gNeX-G_headlineMuted{color:var(--text-primary)}.gNeX-G_subtextCta{flex-direction:column;align-items:center;gap:20px;max-width:540px;margin-top:24px;display:flex}.gNeX-G_subtext{font:400 18px / 1.55 var(--font-sans);letter-spacing:var(--tracking-body);color:var(--neutral-500);margin:0}.gNeX-G_ctaRow{justify-content:center;align-items:center;gap:24px;display:flex}@media (max-width:760px){.gNeX-G_textBlock{padding-top:40px;padding-left:24px;padding-right:24px}.gNeX-G_headline{font-size:clamp(32px,9vw,40px);line-height:1.05}.gNeX-G_subtextCta{gap:20px;margin-top:20px}.gNeX-G_subtext{font:var(--type-body)}.gNeX-G_product{margin-top:40px}}.gNeX-G_product{margin-top:64px;position:relative}.gNeX-G_productStage{justify-content:center;width:100vw;margin-left:-50vw;margin-right:-50vw;display:flex;position:relative;left:50%;right:50%}.gNeX-G_productImage{z-index:1;width:100%;max-width:1248px;padding:0 24px;position:relative}.gNeX-G_announcement{border:1px solid var(--neutral-200);max-width:calc(100% - 32px);font:400 13px / 20px var(--font-sans);color:var(--text-tertiary);background:#fff;border-radius:20px;align-items:center;gap:9px;margin-bottom:14px;padding:5px 9px 5px 6px;display:inline-flex}.gNeX-G_announcementTag{background:var(--marigold-50);border:1px solid var(--marigold-200);color:var(--marigold-700);border-radius:14px;flex-shrink:0;padding:1px 7px;font-size:11px}.gNeX-G_announcement svg{flex-shrink:0}.gNeX-G_announcement:hover{border-color:var(--neutral-400)}.gNeX-G_announcement:focus-visible{outline:2px solid var(--marigold-700);outline-offset:3px}.gNeX-G_announcementText{min-width:0}@media (max-width:480px){.gNeX-G_announcement{gap:6px;padding-left:10px}.gNeX-G_announcementTag{display:none}}
.xdqa5q_surface{border:1px solid var(--neutral-200);background-color:var(--neutral-50);width:100%;min-height:320px;font-family:var(--font-sans);letter-spacing:-.14px;background-image:url("https://decimal.app/support/storyboard-grid.png");background-position:50%;background-repeat:no-repeat;background-size:cover;flex-direction:column;justify-content:center;gap:14px;padding:28px;display:flex;position:relative;overflow:hidden}.xdqa5q_surface.xdqa5q_invRoot{background-image:url("https://decimal.app/support/storyboard-grid.png");background-position:50%;background-repeat:no-repeat;background-size:cover;height:320px;min-height:320px;padding:0;display:block}.xdqa5q_invReduced *,.xdqa5q_invReduced :before,.xdqa5q_invReduced :after{transition:none!important;animation:none!important}.xdqa5q_userBubble{box-sizing:border-box;color:var(--neutral-400);border:1px solid var(--neutral-200);white-space:nowrap;opacity:0;background:#fff;border-radius:4px;padding:9px 12px;font-size:12px;line-height:1.3;transition:opacity .5s cubic-bezier(.22,1,.36,1),transform .6s cubic-bezier(.22,1,.36,1);position:absolute;transform:translateY(-6px);box-shadow:0 1px 6px #0d111714}.xdqa5q_userBubble[data-show=true]{opacity:1;transform:translateY(0)}.xdqa5q_userBubble[data-settled=true]{transform:translateY(32px)}.xdqa5q_thinking,.xdqa5q_decimalLabel{opacity:0;align-items:center;gap:7px;transition:opacity .4s,transform .4s;display:inline-flex;position:absolute;transform:translateY(4px)}.xdqa5q_thinking{color:var(--neutral-600);white-space:nowrap;font-size:12px;font-weight:500}.xdqa5q_decimalLabel{gap:6px;height:14px;line-height:1}.xdqa5q_thinking[data-show=true],.xdqa5q_decimalLabel[data-show=true]{opacity:1;transform:none}.xdqa5q_thinkingGear{width:16px;height:16px;color:var(--neutral-600)}.xdqa5q_gearSpin{transform-box:fill-box;transform-origin:50%;animation:3.2s linear infinite xdqa5q_invSpin}@keyframes xdqa5q_invSpin{to{transform:rotate(360deg)}}.xdqa5q_decimalName{color:var(--text-secondary);font-size:12px;font-weight:500}.xdqa5q_internalPill{box-sizing:border-box;height:14px;color:var(--marigold-400);background:var(--marigold-50);border:1px solid var(--marigold-400);border-radius:999px;align-items:center;padding:0 7px;font-size:9px;font-weight:500;line-height:1;display:inline-flex}.xdqa5q_toolStack{position:absolute}.xdqa5q_toolCard{box-sizing:border-box;transform-origin:top;will-change:transform, opacity;background:#fff;border-radius:8px;padding:11px;transition:opacity .55s cubic-bezier(.22,1,.36,1),transform .55s cubic-bezier(.22,1,.36,1);position:absolute;top:0;left:0;right:0;box-shadow:0 2px 12px #0d111714}.xdqa5q_toolCard[data-state=future]{opacity:0;z-index:1;transform:translateY(24px)scale(.96)}.xdqa5q_toolCard[data-state=front]{opacity:1;z-index:4;transform:none}.xdqa5q_toolCard[data-state=behind1]{opacity:1;z-index:3;transform:translateY(-8px)scale(.9)}.xdqa5q_toolCard[data-state=behind2]{opacity:1;z-index:2;transform:translateY(-13px)scale(.81)}.xdqa5q_toolCard[data-state=gone]{opacity:0;z-index:1;transform:translateY(-20px)scale(.96)}.xdqa5q_toolHead{align-items:center;gap:8px;margin-bottom:9px;display:flex}.xdqa5q_toolGear{width:15px;height:15px;color:var(--text-primary);flex:none}.xdqa5q_toolTitle{letter-spacing:-.1px;min-width:0;color:var(--neutral-400);white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:500;overflow:hidden}.xdqa5q_toolBox{background:var(--neutral-50);border-radius:6px;position:relative;overflow:hidden}.xdqa5q_toolBox:after{content:"";background:linear-gradient(to bottom, #fafafa00, var(--neutral-50));pointer-events:none;height:26px;position:absolute;bottom:0;left:0;right:0}.xdqa5q_toolBoxHead{border-bottom:1px solid var(--neutral-100);color:var(--neutral-400);align-items:center;gap:7px;padding:7px 10px;font-size:10.5px;font-weight:500;display:flex}.xdqa5q_toolBoxHead svg{width:12px;height:12px;color:var(--neutral-400);flex:none}.xdqa5q_copy{color:var(--neutral-300);margin-left:auto;display:inline-flex}.xdqa5q_copy svg{width:12px;height:12px;color:var(--neutral-300)}.xdqa5q_toolList{padding:5px 0}.xdqa5q_row{opacity:0;transition:opacity .35s,transform .35s;transform:translateY(3px)}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row{opacity:1;transform:none}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:first-child{transition-delay:50ms}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:nth-child(2){transition-delay:.11s}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:nth-child(3){transition-delay:.17s}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:nth-child(4){transition-delay:.23s}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:nth-child(5){transition-delay:.29s}.xdqa5q_toolCard:not([data-state=future]) .xdqa5q_row:nth-child(6){transition-delay:.35s}.xdqa5q_logRow{font-family:var(--font-mono);color:var(--neutral-400);align-items:center;gap:9px;padding:2px 10px;font-size:9px;display:flex}.xdqa5q_logTime{color:var(--neutral-300);flex:none}.xdqa5q_logMsg{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.xdqa5q_lvl{flex:none;font-weight:400}.xdqa5q_lvlInfo,.xdqa5q_lvlWarn{color:var(--neutral-400)}.xdqa5q_lvlErr{color:#db3f36}.xdqa5q_fileRow{align-items:center;gap:7px;padding:3px 10px;font-size:10px;display:flex}.xdqa5q_fileRow svg{width:11px;height:11px;color:var(--neutral-400);flex:none}.xdqa5q_fileName{color:var(--neutral-400);flex:none;font-weight:400}.xdqa5q_fileLines{text-overflow:ellipsis;white-space:nowrap;color:var(--neutral-400);overflow:hidden}.xdqa5q_codeRow{font-family:var(--font-mono);color:var(--neutral-400);white-space:pre;gap:10px;padding:0 10px;font-size:9px;line-height:1.55;display:flex}.xdqa5q_codeNum{text-align:right;width:10px;color:var(--neutral-300);flex:none}.xdqa5q_answerCard{box-sizing:border-box;z-index:5;border:1px solid var(--marigold-400);opacity:0;background:#fff;border-radius:4px;height:38.125%;padding:15px 12px;transition:opacity .6s cubic-bezier(.22,1,.36,1),transform .6s cubic-bezier(.22,1,.36,1);position:absolute;overflow:hidden;transform:translateY(12px);box-shadow:0 1px 6px #0d111714}.xdqa5q_answerCard:after{content:"";pointer-events:none;background:linear-gradient(#fff0,#fff);height:24px;position:absolute;bottom:0;left:0;right:0}.xdqa5q_answerCard[data-show=true]{opacity:1;transform:none}.xdqa5q_answerLine{color:var(--neutral-600);margin:0;font-size:12px;line-height:1.25}.xdqa5q_answerLine+.xdqa5q_answerLine{margin-top:6px}.xdqa5q_bar{background:var(--neutral-100);border-radius:2px;height:11px;display:block}.xdqa5q_bar1{width:calc(100% - 19px);margin-top:7px}.xdqa5q_bar2,.xdqa5q_bar3{width:calc(100% - 18px);margin-top:7px;margin-left:18px}.xdqa5q_surface.xdqa5q_evRoot{background-image:url("https://decimal.app/support/storyboard-grid.png");background-position:50%;background-repeat:no-repeat;background-size:cover;height:320px;min-height:320px;padding:0;display:block}.xdqa5q_evScene{transform-origin:50% 45%;opacity:1;transition:transform .5s cubic-bezier(.4,0,1,1),opacity .5s;position:absolute;inset:0;transform:scale(1)}.xdqa5q_evScene[data-exiting=true]{opacity:0;transform:scale(.9)}.xdqa5q_evLift{z-index:2;transition:transform .6s cubic-bezier(.22,1,.36,1);position:absolute;inset:0;transform:translateY(0)}.xdqa5q_evLift[data-lifted=true]{transform:translateY(-15px)}.xdqa5q_evCard{box-sizing:border-box;border:1px solid var(--marigold-400);opacity:0;background:#fff;border-radius:4px;height:92px;transition:opacity .55s cubic-bezier(.22,1,.36,1),transform .55s cubic-bezier(.22,1,.36,1);position:absolute;overflow:hidden;transform:translateY(8px);box-shadow:0 1px 6px #0d111714}.xdqa5q_evCard[data-show=true]{opacity:1;transform:none}.xdqa5q_evCard:before,.xdqa5q_evCard:after{content:"";z-index:1;pointer-events:none;position:absolute;left:0;right:0}.xdqa5q_evCard:before{background:linear-gradient(#fff,#fff0);height:16px;top:0}.xdqa5q_evCard:after{background:linear-gradient(#fff0,#fff);height:22px;bottom:0}.xdqa5q_evScroll{transition:transform .6s cubic-bezier(.65,0,.35,1);position:absolute;top:0;left:12px;right:12px;transform:translateY(0)}.xdqa5q_evScroll[data-grounded=true]{transform:translateY(-92px)}.xdqa5q_evBlock{box-sizing:border-box;height:92px;padding-top:16px}.xdqa5q_evLine{letter-spacing:-.06px;color:var(--neutral-400);margin:0;font-size:12px;line-height:1.3}.xdqa5q_evLine+.xdqa5q_evLine{margin-top:12px}.xdqa5q_evPill{font-family:var(--font-mono);letter-spacing:-.48px;color:#686868;background:var(--neutral-200);white-space:nowrap;border-radius:4px;padding:2px 4px;font-size:12px;line-height:1;display:inline-block}.xdqa5q_evBar{background:var(--neutral-100);border-radius:2px;width:94%;height:11px;margin-top:12px;display:block}.xdqa5q_evSeal{z-index:3;width:38px;height:38px;color:var(--marigold-400);transform-origin:50%;opacity:0;transition:opacity .3s,transform .45s cubic-bezier(.34,1.56,.64,1);position:absolute;transform:scale(.4)}.xdqa5q_evSeal svg{filter:drop-shadow(0 1px 2px #0d11172e);width:100%;height:100%;display:block}.xdqa5q_evSeal[data-show=true]{opacity:1;transform:none}.xdqa5q_evCheck{stroke-dasharray:16;stroke-dashoffset:16px;transition:stroke-dashoffset .35s .18s}.xdqa5q_evCheckDrawn{stroke-dashoffset:0}.xdqa5q_evTree{z-index:0;pointer-events:none;width:100%;height:100%;position:absolute;inset:0;overflow:visible}.xdqa5q_evTree path{fill:none;stroke-width:1px;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke;stroke-dasharray:1;stroke-dashoffset:1px}.xdqa5q_evStem{transition:stroke-dashoffset .35s}.xdqa5q_evBranch{transition:stroke-dashoffset .5s .28s}.xdqa5q_evTree path[data-show=true]{stroke-dashoffset:0}.xdqa5q_evSource{box-sizing:border-box;z-index:1;border:1px solid var(--neutral-200);opacity:0;background:#fff;border-radius:4px;height:171px;transition:opacity .5s cubic-bezier(.22,1,.36,1),transform .5s cubic-bezier(.22,1,.36,1);position:absolute;transform:translateY(12px);box-shadow:0 1px 2px #0d11170a}.xdqa5q_evSource[data-show=true]{opacity:1;transform:none}.xdqa5q_evSourceHead{align-items:center;gap:8px;display:flex;position:absolute;top:12px;left:12px;right:12px}.xdqa5q_evSourceIcon{flex:none;width:18px;height:18px}.xdqa5q_evSourceIcon svg{width:100%;height:100%;display:block}.xdqa5q_evSourceName{color:var(--text-tertiary);font-size:10.5px;font-weight:500}.xdqa5q_evSrcBar{background:var(--neutral-100);border-radius:2px;height:8.25px;position:absolute}@media (max-width:760px){.xdqa5q_surface{padding:18px}}.xdqa5q_surface.xdqa5q_triageRoot{height:320px;min-height:320px;padding:0;display:block}.xdqa5q_queue{will-change:transform;width:51.91%;position:absolute;top:0;left:24.13%}.xdqa5q_ticket{box-sizing:border-box;border:1px solid var(--neutral-200);transform-origin:50%;will-change:transform;background:#fff;border-radius:4px;align-items:center;gap:8px;height:32px;padding:0 10px;transition:border-color .35s cubic-bezier(.22,1,.36,1),box-shadow .35s cubic-bezier(.22,1,.36,1);display:flex;position:absolute;left:0;right:0;box-shadow:0 1px 4px #c4c4c466}.xdqa5q_ticket[data-handled="1"]{border-color:var(--marigold-400);box-shadow:0 0 0 1px var(--marigold-400), 0 2px 8px #f5b80033}.xdqa5q_ticket img{flex:none}.xdqa5q_tNum{width:40px;font-family:var(--font-mono);color:var(--neutral-400);flex:none;font-size:12px;line-height:1}.xdqa5q_tTitle{min-width:0;color:var(--text-tertiary);white-space:nowrap;text-overflow:ellipsis;font-size:12px;line-height:1;overflow:hidden}.xdqa5q_queueFadeTop,.xdqa5q_queueFadeBottom{z-index:3;pointer-events:none;height:40px;position:absolute;left:0;right:0}.xdqa5q_queueFadeTop{background:linear-gradient(to top, #fafafa00, var(--neutral-50));top:0}.xdqa5q_queueFadeBottom{background:linear-gradient(to bottom, #fafafa00, var(--neutral-50));bottom:0}.xdqa5q_cursor{z-index:4;opacity:0;will-change:transform;width:42px;height:auto;transition:opacity .4s;position:absolute;left:66.7%}
.zrhJMq_frame{min-width:0;max-width:100%;margin:32px 0}.zrhJMq_caption{font:500 13px/1.5 var(--font-sans);letter-spacing:-.14px;color:var(--neutral-600);margin:0 0 10px}.zrhJMq_panel{background:#fafaf8;border:1px solid #e5e5df;border-radius:12px;overflow:hidden;box-shadow:0 2px 4px #181c1405}.zrhJMq_toolbar{min-height:48px;font:500 12px/1 var(--font-sans);letter-spacing:-.1px;background:#f4f4f0;border-bottom:1px solid #e8e8e1;justify-content:space-between;align-items:center;gap:12px;padding:8px 12px 8px 20px;display:flex}.zrhJMq_language,.zrhJMq_actions,.zrhJMq_action{align-items:center;display:inline-flex}.zrhJMq_language{color:#62655a;gap:8px}.zrhJMq_actions{gap:4px}.zrhJMq_action{color:#64665d;min-height:32px;font:inherit;cursor:pointer;background:0 0;border:1px solid #0000;border-radius:6px;justify-content:center;gap:6px;padding:7px 9px}.zrhJMq_action:hover{color:#24261f;background:#e9eae3}.zrhJMq_action[aria-pressed=true]{color:#454d34;background:#e7e9df}.zrhJMq_action:focus-visible{outline-offset:2px;outline:2px solid #687153}.zrhJMq_copy{min-width:72px}.zrhJMq_divider{background:#dedfd6;width:1px;height:16px;margin:0 3px}.zrhJMq_pre{tab-size:4;color:#24292e;font-variant-ligatures:none;text-align:left;white-space:pre;scrollbar-width:thin;scrollbar-color:#cccec2 transparent;margin:0;padding:24px;font:13px/1.85 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-x:auto}.zrhJMq_pre code{font:inherit}.zrhJMq_frame[data-wrap=true] .zrhJMq_pre{white-space:pre-wrap;overflow-wrap:anywhere}.zrhJMq_frame[data-wrap=true] .zrhJMq_line{box-sizing:border-box;width:100%;min-height:1lh;padding-left:min(var(--indent), 8ch);text-indent:calc(-1 * min(var(--indent), 8ch));vertical-align:top;display:inline-block}.zrhJMq_pre:focus-visible{outline-offset:-3px;outline:2px solid #687153}.zrhJMq_notice{font:12px/1.5 var(--font-sans);color:#62655a;padding:0 24px 16px;display:block}.zrhJMq_srOnly{clip-path:inset(50%);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}@media (max-width:600px){.zrhJMq_toolbar{padding-left:16px}.zrhJMq_pre{padding:18px 16px;font-size:12px;line-height:1.85}.zrhJMq_action{min-height:36px}}
.HIpb-q_filtersBand{padding:16px 12px}.HIpb-q_section{padding:72px 0}.HIpb-q_grid{grid-template-columns:repeat(3,1fr);margin:0;display:grid;position:relative}.HIpb-q_grid:before{content:"";border-top:1px solid var(--neutral-200);border-left:1px solid var(--neutral-200);pointer-events:none;z-index:2;position:absolute;inset:0}.HIpb-q_card{border-right:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);background:#fff;flex-direction:column;min-height:220px;padding:12px;display:flex;position:relative}.HIpb-q_filler{pointer-events:none}.HIpb-q_nodes{z-index:3;pointer-events:none;position:absolute;inset:0}.HIpb-q_node{width:9px;height:9px;color:var(--neutral-300);line-height:0;display:block;position:absolute}.HIpb-q_cardTop{justify-content:space-between;align-items:center;gap:12px;display:flex}.HIpb-q_name,.HIpb-q_category{font-family:var(--font-sans);letter-spacing:var(--tracking-body);text-transform:none;font-size:13px}.HIpb-q_name{color:var(--neutral-700,#3d434d);font-weight:550}.HIpb-q_category{color:var(--neutral-500);font-weight:500}.HIpb-q_logoWrap{justify-content:center;align-items:center;display:flex;position:absolute;inset:12px}.HIpb-q_logo{object-fit:contain;display:block}.HIpb-q_rounded{border-radius:20%}@media (max-width:900px){.HIpb-q_grid{grid-template-columns:repeat(2,1fr)}.HIpb-q_nodes{display:none}}@media (max-width:560px){.HIpb-q_grid{grid-template-columns:1fr}}.HIpb-q_linkCard:hover{background:var(--marigold-50)}.HIpb-q_linkCard:focus-visible{z-index:4;outline-offset:-3px}.HIpb-q_explore{font:var(--type-label);color:var(--text-tertiary);justify-content:space-between;margin-top:auto;display:flex}.HIpb-q_linkCard .HIpb-q_logoWrap{inset:40px 12px}@media (max-width:900px){.HIpb-q_filler{display:none}}
.DFbwpq_figure{max-width:1040px;margin:32px auto}.DFbwpq_player{aspect-ratio:16/9;background:#171717;position:relative}.DFbwpq_video{border:0;width:100%;height:100%;display:block;position:absolute;inset:0}.DFbwpq_video:focus,.DFbwpq_video:focus-visible{outline:none}
.LRsLgq_head{margin-bottom:48px}.LRsLgq_headLede{max-width:min(560px,100% - 48px);font:var(--type-body);color:var(--neutral-600);margin:16px auto 0}.LRsLgq_line{border-radius:4px;height:14px}.LRsLgq_lineFull{width:100%}.LRsLgq_lineShort{width:72%}.LRsLgq_cardTitle{font-family:var(--font-sans);letter-spacing:-.2px;color:var(--text-primary);margin:4px 0 2px;font-size:18px;font-weight:600}.LRsLgq_cardBody{font-family:var(--font-sans);color:var(--neutral-600);margin:0;font-size:15px;line-height:23px}.LRsLgq_cardIcon{border-radius:10px;width:44px;height:44px}.LRsLgq_media{aspect-ratio:16/7;border-radius:16px;width:100%}.LRsLgq_faqList{border-top:1px solid var(--neutral-200);max-width:min(820px,100% - 48px);margin:0 auto}.LRsLgq_faqItem{border-bottom:1px solid var(--neutral-200)}.LRsLgq_faqSummary{cursor:pointer;font-family:var(--font-sans);color:var(--text-primary);justify-content:space-between;align-items:center;gap:24px;padding:22px 0;font-size:15px;font-weight:600;list-style:none;display:flex}.LRsLgq_faqSummary::-webkit-details-marker{display:none}.LRsLgq_faqSummary:after{content:"+";font-size:var(--display-4);color:var(--neutral-500,var(--neutral-600));flex-shrink:0;font-weight:400;line-height:1}.LRsLgq_faqItem[open] .LRsLgq_faqSummary:after{content:"\u2013"}.LRsLgq_faqAnswer{font:var(--type-body);color:var(--neutral-600);margin:0 0 24px}.LRsLgq_logoGrid{grid-template-columns:repeat(4,1fr)}.LRsLgq_logoTile{border:1px solid var(--neutral-200);background:#fff;border-radius:14px;flex-direction:column;gap:12px;padding:24px;display:flex}.LRsLgq_logoMark{border-radius:9px;width:40px;height:40px}.LRsLgq_certTile{border:1px solid var(--neutral-200);text-align:center;background:#fff;border-radius:14px;flex-direction:column;justify-content:center;align-items:center;gap:14px;padding:32px 20px;display:flex}.LRsLgq_certMark{border-radius:50%;width:48px;height:48px}.LRsLgq_certLabel{font-family:var(--font-sans);letter-spacing:.02em;color:var(--text-primary);margin:0;font-size:15px;font-weight:600}.LRsLgq_rowList{border-top:1px solid var(--neutral-200);flex-direction:column;gap:0;display:flex}.LRsLgq_row{border-bottom:1px solid var(--neutral-200);justify-content:space-between;align-items:center;gap:24px;padding:24px 0;display:flex}.LRsLgq_rowMain{flex-direction:column;flex:1;gap:8px;min-width:0;display:flex}.LRsLgq_rowTitle{font-family:var(--font-sans);color:var(--text-primary);margin:0;font-size:15px;font-weight:600}.LRsLgq_rowMeta{font-family:var(--font-sans);color:var(--neutral-500,var(--neutral-600));font-size:14px}.LRsLgq_rowAside{font-family:var(--font-sans);color:var(--neutral-600);flex-shrink:0;font-size:14px}.LRsLgq_entry{border-top:1px solid var(--neutral-200);grid-template-columns:160px 1fr;gap:32px;padding:36px 0;display:grid}.LRsLgq_entryDate{font-family:var(--font-sans);color:var(--neutral-600);font-size:14px}.LRsLgq_entryBody{flex-direction:column;gap:12px;display:flex}.LRsLgq_tag{border:1px solid var(--neutral-200);font-family:var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--marigold-700);border-radius:999px;align-self:flex-start;padding:4px 10px;font-size:12px;font-weight:500}.LRsLgq_quote{text-align:center;max-width:min(820px,100% - 48px);margin:0 auto}.LRsLgq_quoteText{font-family:var(--font-sans);font-size:var(--display-4);letter-spacing:-.4px;color:var(--text-primary);margin:0;line-height:1.3}.LRsLgq_quoteAttr{font-family:var(--font-sans);color:var(--neutral-600);margin:24px 0 0;font-size:15px}@media (max-width:900px){.LRsLgq_logoGrid{grid-template-columns:repeat(2,1fr)}.LRsLgq_entry{grid-template-columns:1fr;gap:12px}}
.Kl9ugq_heroTitle{max-width:780px;font-size:var(--display-1);letter-spacing:-2px}.Kl9ugq_heroMuted{color:var(--neutral-400)}.Kl9ugq_quoteSection{padding-top:52px;padding-bottom:36px}.Kl9ugq_finalSection{border-bottom:none}@media (max-width:760px){.Kl9ugq_heroTitle{font-size:var(--display-2)}}
.D1rvnq_band,.D1rvnq_filtersBand{padding:12px 0}.D1rvnq_gridSection{padding:0}.D1rvnq_inset{padding-left:12px!important;padding-right:12px!important}.D1rvnq_chip{font-family:var(--font-sans);letter-spacing:0;color:var(--neutral-500);align-self:flex-start;font-size:12px;font-weight:500}.D1rvnq_meta{color:var(--neutral-500);font-size:13px}.D1rvnq_thumb{background:radial-gradient(80% 95% at 14% 16%, var(--marigold-50) 0%, transparent 62%), linear-gradient(180deg, #fdfdfc 0%, var(--neutral-100) 100%);border-radius:0;position:relative;overflow:hidden}.D1rvnq_thumbMark{width:44%;max-width:200px;color:var(--surface-brand);opacity:.4;position:absolute;bottom:-14%;right:-5%}.D1rvnq_thumbImg{object-fit:cover;will-change:transform;width:100%;height:100%;transition:transform .45s cubic-bezier(.2,0,.2,1);display:block;position:absolute;inset:0;transform:scale(1)}.D1rvnq_thumbImg[src="https://decimal.app/blog-covers/ai-support-agent-action-authorization.png"]{object-fit:contain;background:#fffefa}.D1rvnq_thumbImg[src="https://decimal.app/blog-covers/reduce-engineering-escalations.svg"],.D1rvnq_thumbImg[src="https://decimal.app/blog-covers/resolved-ticket-knowledge.svg"],.D1rvnq_thumbImg[src="https://decimal.app/blog-covers/cannot-reproduce.svg"]{object-fit:contain;background:#fafaf9;transform:none}.D1rvnq_featured:hover .D1rvnq_thumbImg{transform:scale(1.05)}.D1rvnq_featured{color:inherit;grid-template-columns:1fr 1.3fr;align-items:center;gap:40px;margin:0 12px;text-decoration:none;display:grid}.D1rvnq_featuredMedia{aspect-ratio:3/2}.D1rvnq_featuredBody{flex-direction:column;justify-content:center;gap:16px;display:flex}.D1rvnq_featuredTitle{font:var(--type-display-4);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0}.D1rvnq_featuredDek{font:var(--type-body-lg);color:var(--neutral-600);margin:0}.D1rvnq_gridSpacer{height:80px;display:none;position:relative}.D1rvnq_spacerLine{z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}.D1rvnq_spacerNode{width:9px;height:9px;color:var(--neutral-300);z-index:6;pointer-events:none;line-height:0;position:absolute;top:0}.D1rvnq_spacerNodeL{left:0;transform:translate(calc(.5px - 50%),calc(.5px - 50%))}.D1rvnq_spacerNodeR{right:0;transform:translate(calc(50% - .5px),calc(.5px - 50%))}.D1rvnq_spacerNodeC1,.D1rvnq_spacerNodeC2{display:none;transform:translate(calc(-50% - .5px),calc(.5px - 50%))}.D1rvnq_postGrid{grid-template-columns:repeat(3,1fr);gap:0;display:grid;position:relative}.D1rvnq_card{border-radius:0;flex-direction:column;gap:12px;padding:12px;display:flex;position:relative}.D1rvnq_cardEmpty{pointer-events:none}.D1rvnq_node{width:9px;height:9px;color:var(--neutral-300);z-index:6;pointer-events:none;line-height:0;display:none;position:absolute}.D1rvnq_nodeTL{top:0;left:0}.D1rvnq_nodeTR{top:0;right:0}.D1rvnq_cardMedia{aspect-ratio:600/491;margin-bottom:4px}.D1rvnq_cardTitle{font-family:var(--font-sans);font-weight:500;font-size:var(--display-5);letter-spacing:-.5px;color:var(--text-primary);margin:0;line-height:1.25}.D1rvnq_cardFill{z-index:1;pointer-events:none;background:0 0;transition:background .15s;position:absolute;inset:1px}.D1rvnq_card:hover .D1rvnq_cardFill{background:#0d11170d}.D1rvnq_cardDek{color:var(--neutral-600);-webkit-line-clamp:2;-webkit-box-orient:vertical;margin:0;font-size:14px;line-height:20px;display:-webkit-box;overflow:hidden}.D1rvnq_cardMeta{margin-top:auto;padding-top:4px}@media (min-width:901px){.D1rvnq_card:not(:nth-child(3n)):after{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to bottom, var(--neutral-300) 0 4px, transparent 4px 8px);width:1px;position:absolute;top:0;bottom:0;right:0}.D1rvnq_card:last-child:after{display:none}.D1rvnq_card:nth-child(n+4):before{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}.D1rvnq_node,.D1rvnq_gridSpacer{display:block}.D1rvnq_spacerNodeC1{display:block;left:33.3333%}.D1rvnq_spacerNodeC2{display:block;left:66.6667%}}@media (max-width:900px){.D1rvnq_postGrid{grid-template-columns:repeat(2,1fr)}}@media (min-width:761px) and (max-width:900px){.D1rvnq_card:not(:nth-child(2n)):after{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to bottom, var(--neutral-300) 0 4px, transparent 4px 8px);width:1px;position:absolute;top:0;bottom:0;right:0}.D1rvnq_card:last-child:after{display:none}.D1rvnq_card:nth-child(n+3):before{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}.D1rvnq_gridSpacer{display:block}.D1rvnq_spacerNodeC1{display:block;left:50%}}@media (max-width:760px){.D1rvnq_featured{grid-template-columns:1fr;gap:20px;margin:0 16px}.D1rvnq_featuredMedia{aspect-ratio:16/10}.D1rvnq_card{padding:24px 16px}.D1rvnq_inset{padding-left:16px!important;padding-right:16px!important}}@media (max-width:560px){.D1rvnq_postGrid{grid-template-columns:1fr}}
.GKRuyq_head{text-align:center;flex-direction:column;align-items:center;max-width:min(720px,100% - 48px);margin:0 auto;display:flex}.GKRuyq_back{color:var(--neutral-500);align-items:center;gap:8px;margin-bottom:24px;font-size:14px;font-weight:500;display:inline-flex}.GKRuyq_back:hover{color:var(--text-primary)}.GKRuyq_backArrow{display:inline-flex;transform:rotate(180deg)}.GKRuyq_title{max-width:720px;font-family:var(--font-sans);font-weight:500;font-size:var(--display-2);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:8px 0 0;line-height:1.12}.GKRuyq_dek{max-width:620px;color:var(--neutral-600);margin:20px 0 0;font-size:17px;line-height:27px}.GKRuyq_meta{color:var(--neutral-500);align-items:center;gap:10px;margin-top:24px;font-size:14px;display:flex}.GKRuyq_dot{color:var(--neutral-300)}.GKRuyq_headActions{margin-top:28px}.GKRuyq_prose{max-width:min(680px,100% - 48px);margin:56px auto 0}.GKRuyq_p{color:var(--neutral-600);margin:0 0 20px;font-size:18px;line-height:30px}.GKRuyq_prose>section:first-child .GKRuyq_h2{margin-top:0}.GKRuyq_h2{font:var(--type-display-4);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:44px 0 16px}.GKRuyq_list{flex-direction:column;gap:10px;margin:0 0 20px;padding-left:24px;display:flex}.GKRuyq_list li{color:var(--neutral-600);font-size:18px;line-height:28px}.GKRuyq_list li::marker{color:var(--marigold-400)}.GKRuyq_proseActions{flex-wrap:wrap;gap:16px;margin-top:32px;display:flex}@media (max-width:760px){.GKRuyq_title{font-size:var(--display-4)}}
._3sEuiq_page{background:#fff}._3sEuiq_sec{padding:96px clamp(20px,3vw,52px)}._3sEuiq_reveal{opacity:1}@media (prefers-reduced-motion:no-preference){._3sEuiq_reveal{animation:linear both _3sEuiq_revealUp;animation-timeline:view();animation-range:entry entry 75%}}@keyframes _3sEuiq_revealUp{0%{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}._3sEuiq_hero{text-align:center;flex-direction:column;align-items:center;padding:120px 0 76px;display:flex;position:relative;overflow:hidden}._3sEuiq_heroGrid{background-image:linear-gradient(var(--neutral-200) 1px, transparent 1px), linear-gradient(90deg, var(--neutral-200) 1px, transparent 1px);opacity:.55;pointer-events:none;z-index:0;background-position:50%;background-size:68px 68px;position:absolute;inset:-1px 0;-webkit-mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%);mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%)}._3sEuiq_heroInner{z-index:1;flex-direction:column;align-items:center;display:flex;position:relative}._3sEuiq_heroTitle{max-width:min(760px,100% - 48px);font-family:var(--font-sans);letter-spacing:-.02em;color:var(--text-primary);margin:22px 0 0;font-size:clamp(38px,5.4vw,60px);font-weight:500;line-height:1.04}._3sEuiq_muted{color:var(--neutral-400)}._3sEuiq_heroLede{max-width:min(560px,100% - 48px);font-family:var(--font-sans);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:22px 0 0;font-size:17px;line-height:27px}._3sEuiq_splitTitle{font-family:var(--font-sans);font-weight:500;font-size:var(--display-3);letter-spacing:-.02em;color:var(--text-primary);margin:0;line-height:1.1}._3sEuiq_splitKicker{max-width:460px;font:var(--type-body-lg);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:16px 0 0}._3sEuiq_valueGrid{border-top:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);grid-template-columns:repeat(3,1fr);margin-top:48px;display:grid}._3sEuiq_valueCard{border-left:1px solid var(--neutral-200);flex-direction:column;padding:32px 30px;display:flex}._3sEuiq_valueCard:last-child{border-right:1px solid var(--neutral-200)}._3sEuiq_valueNum{font-family:var(--font-sans);font-size:var(--display-4);letter-spacing:-.02em;color:var(--marigold-700);margin-bottom:20px;line-height:1}._3sEuiq_roleList{margin-top:40px}._3sEuiq_roleRow{transition:background-color .12s,padding-left .12s}._3sEuiq_roleRow:hover{background:var(--neutral-50);padding-left:16px}._3sEuiq_roleAside{flex-shrink:0;align-items:center;gap:14px;display:inline-flex}._3sEuiq_roleChevron{color:var(--neutral-300);transition:transform .12s,color .12s;display:inline-flex}._3sEuiq_roleRow:hover ._3sEuiq_roleChevron{color:var(--text-primary);transform:translate(3px)}@media (prefers-reduced-motion:reduce){._3sEuiq_roleRow,._3sEuiq_roleChevron{transition:none}._3sEuiq_roleRow:hover{padding-left:0}._3sEuiq_roleRow:hover ._3sEuiq_roleChevron{transform:none}}@media (max-width:900px){._3sEuiq_valueGrid{grid-template-columns:1fr}._3sEuiq_valueCard{border-left:1px solid var(--neutral-200);border-right:1px solid var(--neutral-200)}._3sEuiq_valueCard+._3sEuiq_valueCard{border-top:1px solid var(--neutral-200)}}
.nhiC3q_footer{--footer-bg:#fff;--footer-line:var(--neutral-200);background:var(--footer-bg);font-family:var(--font-sans);letter-spacing:-.16px;font-weight:400}.nhiC3q_frame{max-width:1248px;margin:0 auto;padding:0 24px;position:relative}.nhiC3q_hline{border-top:1px solid var(--footer-line);height:0}.nhiC3q_grid{border-left:1px solid var(--footer-line);border-right:1px solid var(--footer-line);grid-template-columns:1.6fr 1fr 1fr 1fr 1fr;display:grid;position:relative}.nhiC3q_col{padding:48px 24px 64px;position:relative}.nhiC3q_col:last-child{padding-right:48px}.nhiC3q_brand{flex-direction:column;padding-left:48px;display:flex}.nhiC3q_logo{display:inline-flex}.nhiC3q_tagline{max-width:240px;font:var(--type-small);color:var(--neutral-500);margin:18px 0 0}.nhiC3q_socials{gap:16px;margin-top:auto;padding-top:40px;display:flex}.nhiC3q_social{color:var(--neutral-500);transition:color .15s;display:inline-flex}.nhiC3q_social:hover{color:var(--text-primary)}.nhiC3q_heading{color:var(--text-primary);margin:0 0 16px;font-size:15px;font-weight:500;line-height:24px}.nhiC3q_linkList{flex-direction:column;gap:8px;margin:0;padding:0;list-style:none;display:flex}.nhiC3q_link{font:var(--type-body);color:var(--neutral-500);transition:color .15s}.nhiC3q_link:hover{color:var(--text-primary)}.nhiC3q_ch{width:9px;height:9px;color:var(--action-primary);z-index:2;pointer-events:none;line-height:0;display:block;position:absolute}.nhiC3q_chGridTL{top:-.5px;left:-.5px;transform:translate(-50%,-50%)}.nhiC3q_chGridTR{top:-.5px;right:-.5px;transform:translate(50%,-50%)}.nhiC3q_chBarTL{top:-.5px;left:-.5px;transform:translate(-50%,-50%)}.nhiC3q_chBarTR{top:-.5px;right:-.5px;transform:translate(50%,-50%)}.nhiC3q_bottomBar{border-left:1px solid var(--footer-line);border-right:1px solid var(--footer-line);grid-template-columns:1fr auto 1fr;align-items:center;gap:24px;min-height:64px;padding:0 48px 0 44px;display:grid;position:relative}.nhiC3q_status{font-size:var(--body-sm);color:var(--neutral-500);white-space:nowrap;background:#fafafa;border-radius:0;justify-self:start;align-items:center;gap:6px;padding:8px 10px 8px 8px;display:inline-flex}.nhiC3q_statusIcon{line-height:0;display:block}.nhiC3q_statusCore,.nhiC3q_statusRing{transform-box:fill-box;transform-origin:50%;animation:2s ease-in-out infinite nhiC3q_statusPulse}@keyframes nhiC3q_statusPulse{0%,to{opacity:1}50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.nhiC3q_statusCore,.nhiC3q_statusRing{animation:none}}.nhiC3q_copy{font-size:var(--body-sm);color:var(--neutral-500);white-space:nowrap;justify-self:center}.nhiC3q_legal{justify-self:end;align-items:center;gap:20px;margin:0;padding:0;list-style:none;display:flex}.nhiC3q_legalLink{font-size:var(--body-sm);color:var(--neutral-500);white-space:nowrap;cursor:pointer;background:0 0;border:none;padding:0;font-family:inherit;transition:color .15s}.nhiC3q_legalLink:hover{color:var(--text-primary)}@media (max-width:1000px){.nhiC3q_grid{grid-template-columns:1fr 1fr 1fr}.nhiC3q_brand{border-bottom:1px solid var(--footer-line);grid-column:1/-1}}@media (max-width:680px){.nhiC3q_grid{grid-template-columns:1fr 1fr}.nhiC3q_col{padding:28px 24px}.nhiC3q_bottomBar{grid-template-columns:1fr;justify-items:start;gap:16px;padding:24px}.nhiC3q_status,.nhiC3q_copy,.nhiC3q_legal{justify-self:start}.nhiC3q_legal{flex-wrap:wrap;gap:16px}}
.UGmnga_head{text-align:center;flex-direction:column;align-items:center;max-width:min(720px,100% - 48px);margin:0 auto;display:flex}.UGmnga_title{max-width:720px;font-family:var(--font-sans);font-weight:500;font-size:var(--display-2);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:8px 0 0;line-height:1.12}.UGmnga_dek{max-width:620px;color:var(--neutral-600);margin:20px 0 0;font-size:17px;line-height:27px}.UGmnga_updated{font-family:var(--font-sans);color:var(--neutral-500);margin:24px 0 0;font-size:14px}.UGmnga_prose{max-width:min(680px,100% - 48px);margin:56px auto 0}.UGmnga_p{color:var(--neutral-600);margin:0 0 20px;font-size:18px;line-height:30px}.UGmnga_h2{font:var(--type-display-4);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:44px 0 16px}.UGmnga_h3{font-family:var(--font-sans);letter-spacing:-.5px;color:var(--text-primary);margin:36px 0 14px;font-size:22px;font-weight:500;line-height:1.25}.UGmnga_list{flex-direction:column;gap:10px;margin:0 0 20px;padding-left:24px;display:flex}.UGmnga_list li{color:var(--neutral-600);font-size:18px;line-height:28px}.UGmnga_list li::marker{color:var(--neutral-400)}.UGmnga_p a,.UGmnga_list a{color:var(--marigold-700);text-underline-offset:2px;text-decoration:underline}@media (max-width:760px){.UGmnga_title{font-size:var(--display-4)}}
._6H2SEa_breadcrumb{font:var(--type-small);color:var(--text-tertiary);flex-wrap:wrap;gap:12px;padding:26px 56px;display:flex}._6H2SEa_breadcrumb a:hover{color:var(--text-primary)}._6H2SEa_hero{text-align:center;flex-direction:column;align-items:center;padding:24px 24px 64px;display:flex}._6H2SEa_lockup{font:var(--type-label);color:var(--text-tertiary);align-items:center;gap:12px;display:flex}._6H2SEa_lockup img{object-fit:contain}._6H2SEa_hero h1{text-wrap:balance;max-width:760px;margin:24px 0}._6H2SEa_hero>p{max-width:540px}._6H2SEa_actions{flex-wrap:wrap;justify-content:center;align-items:center;gap:24px;margin-top:24px;display:flex}._6H2SEa_inlineLink{font:var(--type-label);color:var(--text-primary);text-underline-offset:5px;align-items:center;gap:10px;display:inline-flex}._6H2SEa_inlineLink:hover{text-decoration:underline}._6H2SEa_inlineLink svg{flex-shrink:0}._6H2SEa_eyebrow{font:var(--type-label);color:var(--text-tertiary);margin:0 0 20px}._6H2SEa_benefits,._6H2SEa_example,._6H2SEa_setup,._6H2SEa_relatedSection{border-top:1px solid var(--neutral-200)}._6H2SEa_sectionIntro{padding:56px 56px 40px}._6H2SEa_sectionIntro h2,._6H2SEa_setup h2,._6H2SEa_relatedHeader h2{font:500 clamp(2rem, 3.35vw, 2.75rem) / 1.14 var(--font-sans);letter-spacing:-.045em;text-wrap:balance;margin:0}._6H2SEa_featureGrid{grid-template-columns:repeat(3,minmax(0,1fr));display:grid}._6H2SEa_feature{border-top:1px solid var(--neutral-200);padding:32px}._6H2SEa_feature+._6H2SEa_feature{border-left:1px solid var(--neutral-200)}._6H2SEa_feature h3,._6H2SEa_access h3,._6H2SEa_relatedCard h3,._6H2SEa_example h3{font:var(--type-title);margin:0 0 16px}._6H2SEa_feature p,._6H2SEa_access p,._6H2SEa_relatedCard p{font:var(--type-body-lg);color:var(--text-tertiary);margin:0}._6H2SEa_example{grid-template-columns:1fr 1fr;align-items:center;gap:64px;padding:64px 56px;display:grid}._6H2SEa_example h2{font:var(--type-display-3);letter-spacing:var(--tracking-display);text-wrap:balance;margin:0;line-height:1.3}._6H2SEa_exampleAnswer p{font:var(--type-body-lg);color:var(--text-tertiary);margin:0}._6H2SEa_setup{grid-template-columns:1fr 1fr;gap:64px;padding:64px 56px;display:grid}._6H2SEa_steps{margin:32px 0;padding:0;list-style:none}._6H2SEa_steps li{align-items:baseline;gap:20px;margin-bottom:24px;display:flex}._6H2SEa_steps li:last-child{margin-bottom:0}._6H2SEa_steps li>span{font:var(--type-label);color:var(--text-tertiary);flex-shrink:0}._6H2SEa_steps p{font:var(--type-body-lg);color:var(--text-tertiary);margin:0}._6H2SEa_access{align-self:start}._6H2SEa_access p{overflow-wrap:anywhere}._6H2SEa_connectionDetails{margin:24px 0}._6H2SEa_connectionDetails h4{font:var(--type-label);margin:0 0 12px}._6H2SEa_relatedHeader{justify-content:space-between;align-items:end;gap:32px;padding:56px 56px 40px;display:flex}._6H2SEa_relatedHeader h2{max-width:580px}._6H2SEa_relatedHeader>a{flex-shrink:0}._6H2SEa_relatedGrid{border-top:1px solid var(--neutral-200);grid-template-columns:repeat(3,minmax(0,1fr));display:grid}._6H2SEa_relatedCard{padding:32px}._6H2SEa_relatedCard+._6H2SEa_relatedCard{border-left:1px solid var(--neutral-200)}._6H2SEa_relatedCard:hover h3{text-underline-offset:5px;text-decoration:underline}._6H2SEa_relatedLogo{justify-content:space-between;align-items:center;margin-bottom:24px;display:flex}._6H2SEa_relatedLogo img{object-fit:contain}._6H2SEa_relatedLogo svg{color:var(--text-tertiary)}@media (max-width:1000px){._6H2SEa_breadcrumb,._6H2SEa_sectionIntro,._6H2SEa_example,._6H2SEa_setup,._6H2SEa_relatedHeader{padding-inline:32px}._6H2SEa_setup{gap:40px}}@media (max-width:640px){._6H2SEa_breadcrumb{padding:24px}._6H2SEa_hero{padding:24px 24px 52px}._6H2SEa_hero h1{font-size:clamp(32px,9vw,40px);line-height:1.05}._6H2SEa_hero>p{font:var(--type-body)}._6H2SEa_sectionIntro,._6H2SEa_relatedHeader{padding:40px 22px 32px}._6H2SEa_featureGrid,._6H2SEa_relatedGrid{grid-template-columns:1fr}._6H2SEa_feature,._6H2SEa_relatedCard{padding:28px 22px}._6H2SEa_feature+._6H2SEa_feature,._6H2SEa_relatedCard+._6H2SEa_relatedCard{border-left:0}._6H2SEa_relatedCard+._6H2SEa_relatedCard{border-top:1px solid var(--neutral-200)}._6H2SEa_example,._6H2SEa_setup{grid-template-columns:1fr;gap:32px;padding:40px 22px}._6H2SEa_access{border-left:0;border-top:1px solid var(--neutral-200);padding:28px 0 0}._6H2SEa_relatedHeader{flex-direction:column;align-items:start;gap:24px}}._6H2SEa_feature h3{min-height:48px}._6H2SEa_feature,._6H2SEa_relatedCard{min-width:0}._6H2SEa_relatedCard:focus-visible{outline-offset:-3px}@media (max-width:1000px){._6H2SEa_example,._6H2SEa_setup{gap:40px}}@media (max-width:760px){._6H2SEa_example,._6H2SEa_setup{grid-template-columns:1fr;gap:28px}._6H2SEa_access{border-top:1px solid var(--neutral-200);padding:28px 0 0}._6H2SEa_relatedHeader{flex-direction:column;align-items:start;gap:24px}}@media (max-width:640px){._6H2SEa_feature h3{min-height:0}}
._2zDcrG_band{padding:12px 0}._2zDcrG_gridSection{padding:0}._2zDcrG_extIcon{width:14px;height:14px;color:var(--neutral-500);flex:none;transition:transform .2s cubic-bezier(.2,0,.2,1)}._2zDcrG_card:hover ._2zDcrG_extIcon,._2zDcrG_featured:hover ._2zDcrG_extIcon{color:var(--text-primary);transform:translate(2px,-2px)}._2zDcrG_featuredTitleRow{align-items:flex-start;gap:12px;display:flex}._2zDcrG_featuredTitleRow ._2zDcrG_extIcon{width:20px;height:20px;margin-top:8px}._2zDcrG_cardTitleRow{justify-content:space-between;align-items:flex-start;gap:8px;display:flex}._2zDcrG_meta{color:var(--neutral-500);font-size:13px}._2zDcrG_thumb{background:radial-gradient(80% 95% at 14% 16%, var(--marigold-50) 0%, transparent 62%), linear-gradient(180deg, #fdfdfc 0%, var(--neutral-100) 100%);border-radius:0;position:relative;overflow:hidden}._2zDcrG_lockup{will-change:transform;justify-content:center;align-items:center;gap:clamp(16px,3.4vw,40px);padding:8% 10%;transition:transform .45s cubic-bezier(.2,0,.2,1);display:flex;position:absolute;inset:0;transform:scale(1)}._2zDcrG_featured:hover ._2zDcrG_lockup,._2zDcrG_card:hover ._2zDcrG_lockup{transform:scale(1.03)}._2zDcrG_lockupKern{flex:none;width:auto;height:clamp(17px,2.5vw,30px);display:block}._2zDcrG_lockupX{font-family:var(--font-sans);color:var(--text-primary);font-size:clamp(13px,1.8vw,22px);font-weight:400}._2zDcrG_lockupLogo{object-fit:contain;width:auto;max-width:46%;height:clamp(17px,2.5vw,30px);display:block}._2zDcrG_lockupSource{font-family:var(--font-sans);letter-spacing:-.5px;color:var(--text-primary);white-space:nowrap;font-size:clamp(17px,2.5vw,30px);font-weight:600}._2zDcrG_featured{color:inherit;grid-template-columns:1fr 1.3fr;align-items:center;gap:40px;margin:0 12px;text-decoration:none;display:grid}._2zDcrG_featuredMedia{aspect-ratio:3/2}._2zDcrG_featuredBody{flex-direction:column;justify-content:center;gap:16px;display:flex}._2zDcrG_featuredTitle{font:var(--type-display-4);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0}._2zDcrG_featuredDek{font:var(--type-body-lg);color:var(--neutral-600);margin:0}._2zDcrG_gridSpacer{height:80px;display:none;position:relative}._2zDcrG_spacerLine{z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}._2zDcrG_spacerNode{width:9px;height:9px;color:var(--neutral-300);z-index:6;pointer-events:none;line-height:0;position:absolute;top:0}._2zDcrG_spacerNodeL{left:0;transform:translate(calc(.5px - 50%),calc(.5px - 50%))}._2zDcrG_spacerNodeR{right:0;transform:translate(calc(50% - .5px),calc(.5px - 50%))}._2zDcrG_spacerNodeC1,._2zDcrG_spacerNodeC2{display:none;transform:translate(calc(-50% - .5px),calc(.5px - 50%))}._2zDcrG_postGrid{grid-template-columns:repeat(3,1fr);gap:0;display:grid;position:relative}._2zDcrG_card{border-radius:0;flex-direction:column;gap:12px;padding:12px;display:flex;position:relative}._2zDcrG_cardEmpty{pointer-events:none}._2zDcrG_node{width:9px;height:9px;color:var(--neutral-300);z-index:6;pointer-events:none;line-height:0;display:none;position:absolute}._2zDcrG_nodeTL{top:0;left:0}._2zDcrG_nodeTR{top:0;right:0}._2zDcrG_cardMedia{aspect-ratio:600/491;margin-bottom:4px}._2zDcrG_cardTitle{font-family:var(--font-sans);font-weight:500;font-size:var(--display-5);letter-spacing:-.5px;color:var(--text-primary);margin:0;line-height:1.25}._2zDcrG_cardFill{z-index:1;pointer-events:none;background:0 0;transition:background .15s;position:absolute;inset:1px}._2zDcrG_card:hover ._2zDcrG_cardFill{background:#0d11170d}._2zDcrG_cardDek{color:var(--neutral-600);-webkit-line-clamp:2;-webkit-box-orient:vertical;margin:0;font-size:14px;line-height:20px;display:-webkit-box;overflow:hidden}._2zDcrG_cardMeta{margin-top:auto;padding-top:4px}@media (min-width:901px){._2zDcrG_card:not(:nth-child(3n)):after{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to bottom, var(--neutral-300) 0 4px, transparent 4px 8px);width:1px;position:absolute;top:0;bottom:0;right:0}._2zDcrG_card:last-child:after{display:none}._2zDcrG_card:nth-child(n+4):before{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}._2zDcrG_node,._2zDcrG_gridSpacer{display:block}._2zDcrG_spacerNodeC1{display:block;left:33.3333%}._2zDcrG_spacerNodeC2{display:block;left:66.6667%}}@media (max-width:900px){._2zDcrG_postGrid{grid-template-columns:repeat(2,1fr)}}@media (min-width:761px) and (max-width:900px){._2zDcrG_card:not(:nth-child(2n)):after{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to bottom, var(--neutral-300) 0 4px, transparent 4px 8px);width:1px;position:absolute;top:0;bottom:0;right:0}._2zDcrG_card:last-child:after{display:none}._2zDcrG_card:nth-child(n+3):before{content:"";z-index:2;pointer-events:none;background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);height:1px;position:absolute;top:0;left:0;right:0}._2zDcrG_gridSpacer{display:block}._2zDcrG_spacerNodeC1{display:block;left:50%}}@media (max-width:760px){._2zDcrG_featured{grid-template-columns:1fr;gap:20px;margin:0 16px}._2zDcrG_featuredMedia{aspect-ratio:16/10}._2zDcrG_card{padding:24px 16px}}@media (max-width:560px){._2zDcrG_postGrid{grid-template-columns:1fr}}
.sxuMuG_wrap{justify-content:center;min-height:72vh}.sxuMuG_code{font-family:var(--font-sans);letter-spacing:-4px;color:var(--surface-brand);align-items:center;gap:8px;margin:0 0 8px;font-size:168px;font-weight:500;line-height:1;display:inline-flex}.sxuMuG_gear{transform-origin:50%;width:.74em;height:.74em;animation:9s linear infinite sxuMuG_spin}@keyframes sxuMuG_spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.sxuMuG_gear{animation:none}}.sxuMuG_title{font-size:var(--display-2);margin-top:4px}.sxuMuG_links{border-top:1px solid var(--neutral-200);flex-wrap:wrap;justify-content:center;gap:10px 24px;margin-top:40px;padding-top:28px;display:flex}.sxuMuG_link{font-family:var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--neutral-500);font-size:12px;font-weight:500;text-decoration:none;transition:color .15s}.sxuMuG_link:hover{color:var(--marigold-700)}@media (max-width:760px){.sxuMuG_code{letter-spacing:-3px;font-size:92px}.sxuMuG_title{font-size:var(--display-4)}}
.E0kJGG_main{max-width:1248px;margin:0 auto;padding:56px 24px 0}.E0kJGG_home{background:#fff}.E0kJGG_productImage{width:100%}.E0kJGG_productImage img{width:100%;height:auto;display:block}
._2TCntq_intro{padding-top:72px}._2TCntq_intro>div:first-child{margin-bottom:72px}._2TCntq_introTight{padding-top:72px}._2TCntq_introTight>div:first-child{margin-bottom:40px}._2TCntq_grid{--line:var(--neutral-200);grid-template-columns:repeat(3,1fr);display:grid;position:relative}._2TCntq_grid:before,._2TCntq_grid:after{content:"";border-top:1px dashed var(--line);z-index:2;pointer-events:none;position:absolute;left:0;right:0}._2TCntq_grid:before{top:0}._2TCntq_grid:after{bottom:0}._2TCntq_cell{flex-direction:column;min-height:176px;padding:28px;display:flex;position:relative}._2TCntq_cardIcon{z-index:1;width:22px;height:22px;color:var(--neutral-400);margin-bottom:18px;position:relative}._2TCntq_nodes{z-index:4;pointer-events:none;position:absolute;inset:0}._2TCntq_node{width:9px;height:9px;color:var(--neutral-300);line-height:0;display:block;position:absolute}@media (max-width:900px){._2TCntq_nodes{display:none}}._2TCntq_cell:before,._2TCntq_cell:after{content:"";z-index:2;pointer-events:none;position:absolute}._2TCntq_cell:after{top:0;bottom:0;right:0}._2TCntq_cell:before{bottom:0;left:0;right:0}@media (min-width:901px){._2TCntq_cell:not(:nth-child(3n)):after{border-right:1px dashed var(--line)}._2TCntq_cell:nth-child(-n+3):before{border-bottom:1px dashed var(--line)}}._2TCntq_cardTitle{z-index:1;font-family:var(--font-sans);letter-spacing:var(--tracking-body);color:var(--text-secondary);margin:0 0 8px;font-size:18px;font-weight:500;line-height:24px;position:relative}._2TCntq_cardBody{z-index:1;font:var(--type-body);letter-spacing:var(--tracking-body);color:var(--neutral-500);margin:0;position:relative}._2TCntq_badges{justify-content:center;align-items:center;gap:20px;display:flex}._2TCntq_badge{width:64px;height:64px;display:block}._2TCntq_faqList{border-top:1px solid var(--neutral-200);max-width:min(820px,100% - 48px);margin:0 auto}._2TCntq_faqItem{border-bottom:1px solid var(--neutral-200)}._2TCntq_faqSummary{cursor:pointer;font-family:var(--font-sans);letter-spacing:var(--tracking-body);color:var(--text-primary);justify-content:space-between;align-items:center;gap:24px;padding:22px 0;font-size:17px;font-weight:500;list-style:none;display:flex}._2TCntq_faqSummary::-webkit-details-marker{display:none}._2TCntq_faqSummary:after{content:"+";font-size:var(--display-4);color:var(--neutral-500);flex-shrink:0;font-weight:400;line-height:1;transition:transform .25s}._2TCntq_faqItem[open] ._2TCntq_faqSummary:after{content:"\u2013"}._2TCntq_faqAnswer{font:var(--type-body);color:var(--neutral-600);margin:0 0 24px}._2TCntq_faqItem[open] ._2TCntq_faqAnswer{animation:.3s both _2TCntq_faqReveal}@keyframes _2TCntq_faqReveal{0%{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){._2TCntq_faqItem[open] ._2TCntq_faqAnswer{animation:none}._2TCntq_faqSummary:after{transition:none}}@media (min-width:561px) and (max-width:900px){._2TCntq_grid{grid-template-columns:repeat(2,1fr)}._2TCntq_cell:not(:nth-child(2n)):after{border-right:1px dashed var(--line)}._2TCntq_cell:not(:nth-last-child(-n+2)):before{border-bottom:1px dashed var(--line)}}@media (max-width:560px){._2TCntq_grid{grid-template-columns:1fr}._2TCntq_cell:not(:last-child):before{border-bottom:1px dashed var(--line)}}
.vuf7xa_banner{z-index:100;border:1px solid var(--neutral-200);background:#fff;flex-direction:column;gap:12px;width:340px;max-width:calc(100vw - 32px);padding:16px;animation:.24s both vuf7xa_rise;display:flex;position:fixed;bottom:16px;left:auto;right:16px;box-shadow:0 8px 32px #0d11171f}@keyframes vuf7xa_rise{0%{opacity:0;transform:translateY(8px)}}.vuf7xa_body{color:var(--text-tertiary);margin:0;font-size:13px;line-height:19px}.vuf7xa_body a{color:var(--text-secondary);text-underline-offset:2px;text-decoration:underline}.vuf7xa_actions{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.vuf7xa_actions .vuf7xa_btnPrimary,.vuf7xa_actions .vuf7xa_btnSecondary{flex:auto}.vuf7xa_actions .vuf7xa_btnText{flex-basis:100%}.vuf7xa_btn{font-family:var(--font-sans);cursor:pointer;border:1px solid #0000;justify-content:center;align-items:center;padding:8px 14px;font-size:13px;font-weight:500;line-height:16px;transition:filter .15s,transform 50ms,box-shadow 50ms,background .15s;display:inline-flex}.vuf7xa_btnPrimary{background:var(--action-primary);color:var(--text-primary);box-shadow:0 2px 0 0 var(--marigold-400)}.vuf7xa_btnPrimary:hover{filter:brightness(.97)}.vuf7xa_btnPrimary:active{box-shadow:0 0 0 0 var(--marigold-400);transform:translateY(2px)}.vuf7xa_btnSecondary{color:var(--text-primary);border-color:var(--neutral-300);box-shadow:0 2px 0 0 var(--neutral-200);background:#fff}.vuf7xa_btnSecondary:hover{background:var(--neutral-50)}.vuf7xa_btnSecondary:active{box-shadow:0 0 0 0 var(--neutral-200);transform:translateY(2px)}.vuf7xa_btnText{color:var(--text-tertiary);background:0 0;padding:4px 0;font-size:12px}.vuf7xa_btnText:hover{color:var(--text-primary)}.vuf7xa_btn:focus-visible,.vuf7xa_switch:focus-visible{outline:2px solid var(--marigold-400);outline-offset:2px}.vuf7xa_overlay{z-index:110;background:#0d111766;justify-content:center;align-items:center;padding:16px;animation:.18s both vuf7xa_fade;display:flex;position:fixed;inset:0}@keyframes vuf7xa_fade{0%{opacity:0}}.vuf7xa_modal{border:1px solid var(--neutral-200);background:#fff;flex-direction:column;gap:18px;width:100%;max-width:520px;max-height:calc(100vh - 32px);padding:24px;display:flex;overflow-y:auto;box-shadow:0 16px 48px #0d11173d}.vuf7xa_modalTitle{color:var(--text-primary);margin:0;font-size:18px;font-weight:600}.vuf7xa_categories{flex-direction:column;display:flex}.vuf7xa_category{border-top:1px solid var(--neutral-200);justify-content:space-between;align-items:flex-start;gap:16px;padding:16px 0;display:flex}.vuf7xa_category:last-child{border-bottom:1px solid var(--neutral-200)}.vuf7xa_catText{flex:1}.vuf7xa_catTitle{color:var(--text-primary);margin:0 0 4px;font-size:14px;font-weight:600}.vuf7xa_catDesc{color:var(--text-tertiary);margin:0;font-size:12px;line-height:17px}.vuf7xa_alwaysOn{color:var(--marigold-700);white-space:nowrap;padding-top:2px;font-size:12px;font-weight:500}.vuf7xa_switch{background:var(--neutral-300);cursor:pointer;border:none;border-radius:999px;flex-shrink:0;width:40px;height:24px;padding:0;transition:background .15s;position:relative}.vuf7xa_switchOn{background:var(--marigold-400)}.vuf7xa_switchKnob{background:#fff;border-radius:50%;width:18px;height:18px;transition:transform .15s;position:absolute;top:3px;left:3px;box-shadow:0 1px 2px #0d11174d}.vuf7xa_switchOn .vuf7xa_switchKnob{transform:translate(16px)}.vuf7xa_modalActions{flex-wrap:wrap;gap:8px;display:flex}.vuf7xa_modalActions .vuf7xa_btnPrimary{margin-left:auto}

</style><style data-inlined="/_next/static/immutable/chunks/063_bwdpjd5y_.css">
:root{--marigold-50:#fffdf0;--marigold-200:#ffe99a;--marigold-400:#f5b800;--marigold-600:#b38400;--marigold-700:#8a6500;--marigold-900:#382a00;--action-primary:#ffd84d;--text-primary:#202020;--text-secondary:#2a2a2a;--text-tertiary:#646464;--icon-default:#0d1117;--neutral-50:#fafafa;--neutral-100:#f2f2f2;--neutral-200:#e8e8e8;--neutral-300:#c4c4c4;--neutral-400:#7a7a7a;--neutral-500:#6b6b6b;--neutral-600:#646464;--surface-brand:#f5b800;--font-sans:var(--font-inter), system-ui, sans-serif;--font-mono:var(--font-geist-mono), ui-monospace, monospace;--tracking-display:-.01em;--tracking-body:-.01em;--type-display-1:500 clamp(36px, 4.6vw, 56px) / 1 var(--font-sans);--type-display-2:500 clamp(26px, 2.6vw, 32px) / 1.125 var(--font-sans);--type-display-3:500 28px / 1.2 var(--font-sans);--type-display-4:500 24px / 1.3 var(--font-sans);--type-display-5:500 20px / 1.3 var(--font-sans);--type-title:500 17px / 24px var(--font-sans);--type-body:400 15px / 24px var(--font-sans);--type-body-lg:400 16px / 24px var(--font-sans);--type-small:400 13px / 20px var(--font-sans);--type-label:500 13px / 20px var(--font-sans);--type-nav:450 13px / 16px var(--font-sans);--type-meta:400 12px / 16px var(--font-sans);--type-kicker:500 12px / 16px var(--font-sans);--display-1:clamp(36px, 4.6vw, 56px);--display-2:clamp(26px, 2.6vw, 32px);--display-3:28px;--display-4:24px;--display-5:20px;--body-lg:15px;--body-md:15px;--body-sm:13px}@property --beam-angle{syntax:"<angle>";inherits:false;initial-value:0deg}*{box-sizing:border-box}html,body{margin:0;padding:0;overflow-x:clip}body{color:var(--text-primary);font:var(--type-body);font-feature-settings:"cv01", "ss03";font-optical-sizing:auto;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;background:#fff}a{color:inherit;text-decoration:none}:focus-visible{outline:2px solid var(--marigold-600);outline-offset:2px;border-radius:2px}::selection{background:var(--marigold-200);color:var(--text-primary)}:root{--type-page-heading:500 clamp(36px, 4vw, 48px) / 1.15 var(--font-sans);--type-home-heading:500 clamp(40px, 5vw, 60px) / 1.04 var(--font-sans)}h1[data-page-heading]{font:var(--type-page-heading);letter-spacing:-.03em;text-wrap:balance}h1[data-page-heading=hero]{font:var(--type-home-heading);letter-spacing:-.032em}

</style><style data-inlined="/_next/static/immutable/chunks/0go66029idfzo.css">
.qby11a_cta{white-space:nowrap;background:var(--action-primary);min-height:42px;color:var(--text-primary);font:400 13px / 20px var(--font-sans);border:1px solid var(--marigold-400);cursor:pointer;box-shadow:none;border-radius:7px;justify-content:center;align-items:center;gap:12px;padding:10px 16px;transition:background .15s,border-color .15s;display:inline-flex}.qby11a_fullWidth{justify-content:center;width:100%;padding:12px 20px}.qby11a_cta:hover{background:var(--marigold-400)}.qby11a_cta:active{box-shadow:none;transform:none}.qby11a_icon{flex-shrink:0;width:16px;height:16px;display:inline-flex;position:relative}.qby11a_icon svg{transition:opacity .5s,transform .5s;position:absolute;inset:0}.qby11a_iconArrow{opacity:0;transform:translate(-3px)}.qby11a_cta:hover .qby11a_iconChevron{opacity:0;transform:translate(3px)}.qby11a_cta:hover .qby11a_iconArrow{opacity:1;transform:translate(0)}.qby11a_sm{min-height:36px;padding:7px 12px}.qby11a_cta:focus-visible{outline:2px solid var(--marigold-700);outline-offset:3px}@media (prefers-reduced-motion:reduce){.qby11a_cta,.qby11a_icon svg{transition:none}}
.IGBQEq_btn{white-space:nowrap;min-height:42px;color:var(--text-primary);font:400 13px / 20px var(--font-sans);border:1px solid var(--neutral-200);cursor:pointer;box-shadow:none;background:#fff;border-radius:7px;justify-content:center;align-items:center;gap:12px;padding:10px 16px;transition:background .15s,border-color .15s;display:inline-flex}.IGBQEq_fullWidth{justify-content:center;width:100%;padding:12px 20px}.IGBQEq_btn:hover{background:var(--neutral-50)}.IGBQEq_btn:active{box-shadow:none;transform:none}.IGBQEq_icon{flex-shrink:0;width:16px;height:16px;display:inline-flex;position:relative}.IGBQEq_icon svg{transition:opacity .5s,transform .5s;position:absolute;inset:0}.IGBQEq_iconArrow{opacity:0;transform:translate(-3px)}.IGBQEq_btn:hover .IGBQEq_iconChevron{opacity:0;transform:translate(3px)}.IGBQEq_btn:hover .IGBQEq_iconArrow{opacity:1;transform:translate(0)}.IGBQEq_sm{min-height:36px;padding:7px 12px}.IGBQEq_btn:focus-visible{outline:2px solid var(--marigold-700);outline-offset:3px}@media (prefers-reduced-motion:reduce){.IGBQEq_btn,.IGBQEq_icon svg{transition:none}}
._9CdBVa_ext{pointer-events:none;z-index:2;position:absolute;inset:-1px 0}._9CdBVa_node{width:9px;height:9px;color:var(--neutral-300);line-height:0;display:block;position:absolute}._9CdBVa_ntl{top:0;left:0;transform:translate(calc(.5px - 50%),calc(.5px - 50%))}._9CdBVa_ntr{top:0;left:100%;transform:translate(calc(-50% - .5px),calc(.5px - 50%))}._9CdBVa_nbl{top:100%;left:0;transform:translate(calc(.5px - 50%),calc(-50% - .5px))}._9CdBVa_nbr{top:100%;left:100%;transform:translate(calc(-50% - .5px),calc(-50% - .5px))}
.QQa2kW_hero{position:relative;overflow:hidden}.QQa2kW_heroGrid{background-image:linear-gradient(var(--neutral-200) 1px, transparent 1px), linear-gradient(90deg, var(--neutral-200) 1px, transparent 1px);opacity:.55;pointer-events:none;z-index:0;background-position:50%;background-size:68px 68px;position:absolute;inset:-1px 0;-webkit-mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%);mask:radial-gradient(120% 90% at 50% 38%,#000 22%,#0000 68%)}.QQa2kW_heroInner{z-index:1;flex-direction:column;align-items:center;display:flex;position:relative}.QQa2kW_featureStack{--ease-out-brand:cubic-bezier(.22, 1, .36, 1);--dur-reveal:.55s;flex-direction:column;gap:80px;display:flex}.QQa2kW_armed .QQa2kW_revealMedia{opacity:0;transform:translateY(20px)}.QQa2kW_armed.QQa2kW_visible .QQa2kW_revealMedia{opacity:1;transition:opacity var(--dur-reveal) var(--ease-out-brand), transform var(--dur-reveal) var(--ease-out-brand);transform:none}@media (prefers-reduced-motion:reduce){.QQa2kW_armed .QQa2kW_revealMedia{opacity:1!important;transition:none!important;transform:none!important}}.QQa2kW_quoteSection{padding-top:56px}.QQa2kW_featureRow{grid-template-columns:1fr 1fr;align-items:start;gap:56px;padding:0 40px;display:grid}.QQa2kW_gridSection{border-bottom:none!important;padding:0!important}.QQa2kW_grid{gap:0;position:relative}.QQa2kW_grid:before{content:"";background:repeating-linear-gradient(to bottom, var(--neutral-300) 0 4px, transparent 4px 8px);z-index:0;width:1px;position:absolute;top:0;bottom:0;left:50%;transform:translate(-.5px)}.QQa2kW_gridRow{align-items:center;gap:0;padding:0;position:relative}.QQa2kW_gridRow:not(:first-child):before{content:"";background:repeating-linear-gradient(to right, var(--neutral-300) 0 4px, transparent 4px 8px);z-index:1;height:1px;position:absolute;top:0;left:0;right:0}.QQa2kW_grid .QQa2kW_featureMediaLive{padding:12px}.QQa2kW_grid .QQa2kW_featureText{padding:16px 24px}.QQa2kW_gridCross{z-index:2;width:8px;height:8px;margin-top:-3.5px;position:absolute;top:0;transform:translate(-.5px)}.QQa2kW_gridCross:before,.QQa2kW_gridCross:after{content:"";background:var(--neutral-300);position:absolute}.QQa2kW_gridCross:before{height:1px;top:50%;left:0;right:0;transform:translateY(-50%)}.QQa2kW_gridCross:after{width:1px;top:0;bottom:0;left:50%;transform:translate(-50%)}.QQa2kW_gridCrossL{margin-left:-3.5px;left:0}.QQa2kW_gridCrossR{margin-right:-3.5px;right:0}.QQa2kW_reverse .QQa2kW_featureMedia,.QQa2kW_reverse .QQa2kW_featureMediaLive{order:2}.QQa2kW_featureMedia{aspect-ratio:4/3;border-radius:16px}.QQa2kW_featureMediaLive{border-radius:16px}.QQa2kW_featureText{flex-direction:column;gap:16px;display:flex}.QQa2kW_featureTitle{font-family:var(--font-sans);font-weight:500;font-size:var(--display-5);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0;line-height:1.2}.QQa2kW_featureBody{font:var(--type-body);color:var(--neutral-600);margin:0}@media (max-width:760px){.QQa2kW_featureRow{grid-template-columns:minmax(0,1fr);gap:24px}.QQa2kW_reverse .QQa2kW_featureMedia,.QQa2kW_reverse .QQa2kW_featureMediaLive{order:0}.QQa2kW_featureRow:not(.QQa2kW_reverse) .QQa2kW_featureText,.QQa2kW_reverse .QQa2kW_featureText{padding-left:24px;padding-right:24px}.QQa2kW_featureRow:not(.QQa2kW_reverse) .QQa2kW_featureMedia,.QQa2kW_reverse .QQa2kW_featureMedia,.QQa2kW_featureRow:not(.QQa2kW_reverse) .QQa2kW_featureMediaLive,.QQa2kW_reverse .QQa2kW_featureMediaLive{margin-left:0;margin-right:0}.QQa2kW_grid:before,.QQa2kW_gridCross{display:none}.QQa2kW_grid .QQa2kW_featureMediaLive{padding:0}.QQa2kW_grid .QQa2kW_featureText{padding:0 24px}.QQa2kW_grid .QQa2kW_gridRow{padding:32px 0}.QQa2kW_grid .QQa2kW_gridRow:first-child{padding-top:0}}
.meON9a_band{margin:48px calc(-1 * var(--grid-rule-reach)) 0;border-top:1px solid var(--neutral-200);border-bottom:1px solid var(--neutral-200);position:relative}.meON9a_viewport{overflow:hidden}.meON9a_track{will-change:transform;width:max-content;display:flex}.meON9a_seq{flex:none;display:flex}.meON9a_item{border-left:1px solid var(--neutral-200);flex:none;justify-content:center;align-items:center;width:clamp(148px,16.66vw,208px);min-height:116px;padding:16px;display:flex}.meON9a_item img{object-fit:contain;filter:grayscale();opacity:.75;width:auto;max-width:100%}.meON9a_static{width:100%}.meON9a_static .meON9a_seq{flex:1;justify-content:space-around}.meON9a_static .meON9a_item{flex:1;width:auto}
.wfZGla_figure{text-align:center;flex-direction:column;align-items:center;max-width:min(820px,100% - 48px);margin:0;display:flex}.wfZGla_start{text-align:left;align-items:flex-start;max-width:none}.wfZGla_logo{opacity:.85;width:auto;height:24px;margin-bottom:28px;display:block}.wfZGla_logoMask{aspect-ratio:298/122;background:var(--text-primary);opacity:.85;height:22px;margin-bottom:28px;display:block;-webkit-mask-position:50%;mask-position:50%;-webkit-mask-size:contain;mask-size:contain;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}.wfZGla_text{font-family:var(--font-sans);font-weight:500;font-size:var(--display-3);letter-spacing:var(--tracking-display);color:var(--text-primary);margin:0;line-height:1.3}.wfZGla_cite{align-items:center;gap:6px;margin-top:32px;display:flex}.wfZGla_meta{text-align:left;flex-direction:column;align-items:flex-start;display:flex}.wfZGla_author{font-family:var(--font-sans);color:var(--text-secondary);font-size:18px;font-weight:500;line-height:24px}.wfZGla_role{font:var(--type-body);color:var(--text-tertiary)}.wfZGla_link{font-family:var(--font-sans);letter-spacing:.04em;text-transform:uppercase;color:var(--marigold-600);align-items:center;gap:7px;margin-top:8px;font-size:12px;font-weight:500;text-decoration:none;transition:color .15s;display:inline-flex}.wfZGla_link:hover{color:var(--marigold-900)}@media (max-width:760px){.wfZGla_text{font-size:var(--display-4)}}

</style><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><link rel="preload" href="#" as="image"/><title>Kern | A self-hosted git forge</title><meta name="description" content="Kern is a single-owner git forge running on Cloudflare Workers. Every repo is private from birth; publishing is an explicit act."/><meta name="application-name" content="Kern"/><meta name="robots" content="index, follow"/><meta name="googlebot" content="index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1"/><link rel="canonical" href="/"/><link rel="alternate" type="text/markdown" href="/llms.txt"/><meta property="og:title" content="Kern | A self-hosted git forge"/><meta property="og:description" content="Kern is a single-owner git forge that runs entirely on your own Cloudflare account: clone, push and fetch over real git Smart HTTP, keep private repos behind tokens, and open public repos to anonymous reads."/><meta property="og:url" content="https://kern.auxlo.xyz"/><meta name="twitter:card" content="summary"/><meta name="twitter:title" content="Kern | A self-hosted git forge"/><meta name="twitter:description" content="Kern is a single-owner git forge that runs entirely on your own Cloudflare account: clone, push and fetch over real git Smart HTTP, keep private repos behind tokens, and open public repos to anonymous reads."/><link rel="icon" href="#" sizes="any" type="image/svg+xml"/><meta name="next-size-adjust" content=""/></head><body><div hidden=""><!--$--><!--/$--></div><header class="_9fWxfa_header"><div class="_9fWxfa_inner"><a class="yhzQLG_trigger" aria-label="Kern home" href="/"><svg width="111" height="24" viewBox="0 0 111 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="qdM01q_mark"><g class="qdM01q_gear"><path d="M15 1.33464V9.00065H24L22.6667 15.0007H15V24.0013L9 22.668V15.0007L0 15.0013L1.33333 9.00065H9V0L15 1.33464ZM12 8.00065C9.79086 8.00065 8 9.79151 8 12.0007C8.00018 14.2096 9.79097 16.0007 12 16.0007C14.209 16.0007 15.9998 14.2096 16 12.0007C16 9.79151 14.2091 8.00065 12 8.00065Z" fill="#F5B800"></path><path d="M21.6638 6.57806L16.2431 11.9987L22.6071 18.3627L17.4216 21.6625L12.0005 16.2414L5.63604 22.6058L2.33621 17.4204L7.75782 11.9987L1.3934 5.63525L6.57931 2.33496L12.0005 7.75611L18.364 1.39261L21.6638 6.57806ZM14.8284 9.17078C13.2663 7.60868 10.7337 7.60868 9.17157 9.17078C7.60971 10.7329 7.60955 13.2656 9.17157 14.8276C10.7336 16.3897 13.2663 16.3895 14.8284 14.8276C16.3905 13.2655 16.3905 10.7329 14.8284 9.17078Z" fill="#F5B800"></path></g><path d="M39.2891 4.89062C40.6641 4.89062 41.8672 5.22656 42.8984 5.89844C43.9297 6.57031 44.7344 7.51562 45.3125 8.73438C45.8906 9.9375 46.1797 11.3516 46.1797 12.9766C46.1797 14.4766 45.9141 15.7969 45.3828 16.9375C44.8516 18.0625 44.1016 18.9375 43.1328 19.5625C42.1641 20.1875 41.0391 20.5 39.7578 20.5H33.2422V4.89062H39.2891ZM35.5625 7.02344V18.3906H39.5234C40.8672 18.3906 41.9141 17.9141 42.6641 16.9609C43.4141 16.0078 43.7891 14.6797 43.7891 12.9766C43.7891 11.0859 43.375 9.625 42.5469 8.59375C41.7188 7.54688 40.5547 7.02344 39.0547 7.02344H35.5625ZM47.1484 14.4531C47.1484 13.1719 47.3828 12.0703 47.8516 11.1484C48.3203 10.2266 48.9766 9.51562 49.8203 9.01562C50.6797 8.51562 51.6953 8.26562 52.8672 8.26562C53.9922 8.26562 54.9922 8.53125 55.8672 9.0625C56.7422 9.57812 57.4219 10.2969 57.9062 11.2188C58.4062 12.125 58.6562 13.1641 58.6562 14.3359V15.0625H49.5625C49.7344 17.5156 50.8906 18.7422 53.0312 18.7422C53.8906 18.7422 54.5781 18.5547 55.0938 18.1797C55.6094 17.7891 55.9297 17.2656 56.0547 16.6094H58.5156C58 19.3281 56.1641 20.6875 53.0078 20.6875C51.8047 20.6875 50.7656 20.4375 49.8906 19.9375C49.0156 19.4219 48.3359 18.7031 47.8516 17.7812C47.3828 16.8438 47.1484 15.7344 47.1484 14.4531ZM52.8906 10.0938C50.9531 10.0938 49.8516 11.1797 49.5859 13.3516H56.1719C56.0938 12.3672 55.75 11.5781 55.1406 10.9844C54.5469 10.3906 53.7969 10.0938 52.8906 10.0938ZM59.625 14.4531C59.625 13.1875 59.8672 12.0859 60.3516 11.1484C60.8359 10.2109 61.5078 9.48438 62.3672 8.96875C63.2266 8.45312 64.2344 8.19531 65.3906 8.19531C66.4375 8.19531 67.3672 8.39844 68.1797 8.80469C68.9922 9.19531 69.6406 9.75781 70.125 10.4922C70.625 11.2109 70.9141 12.0703 70.9922 13.0703H68.6016C68.5703 12.1797 68.2656 11.4922 67.6875 11.0078C67.1094 10.5078 66.3438 10.2578 65.3906 10.2578C64.3125 10.2578 63.4766 10.625 62.8828 11.3594C62.3047 12.0938 62.0156 13.125 62.0156 14.4531C62.0156 15.7969 62.3125 16.8438 62.9062 17.5938C63.5 18.3281 64.3281 18.6953 65.3906 18.6953C66.3281 18.6953 67.0859 18.4688 67.6641 18.0156C68.2422 17.5625 68.5547 16.9219 68.6016 16.0938H70.9922C70.8516 17.5469 70.2734 18.6875 69.2578 19.5156C68.2422 20.3438 66.9531 20.7578 65.3906 20.7578C64.25 20.7578 63.2422 20.5 62.3672 19.9844C61.5078 19.4531 60.8359 18.7188 60.3516 17.7812C59.8672 16.8281 59.625 15.7188 59.625 14.4531ZM72.0078 4.60938H74.6797V6.90625H72.0078V4.60938ZM72.1719 8.5H74.5156V20.5H72.1719V8.5ZM83.6875 13.3984C83.6875 12.3203 83.4453 11.5469 82.9609 11.0781C82.4922 10.5938 81.8438 10.3516 81.0156 10.3516C80.2344 10.3516 79.5781 10.625 79.0469 11.1719C78.5312 11.7031 78.2734 12.3906 78.2734 13.2344V20.5H75.9297V8.5H78.2734V10.2578C78.6953 9.60156 79.2266 9.09375 79.8672 8.73438C80.5078 8.375 81.1641 8.19531 81.8359 8.19531C82.7266 8.19531 83.5078 8.42188 84.1797 8.875C84.8672 9.3125 85.3672 9.96094 85.6797 10.8203C86.0703 9.97656 86.625 9.32812 87.3438 8.875C88.0781 8.42188 88.8281 8.19531 89.5938 8.19531C90.7969 8.19531 91.7891 8.60156 92.5703 9.41406C93.3672 10.2109 93.7656 11.375 93.7656 12.9062V20.5H91.4453V13.3984C91.4453 12.3203 91.2031 11.5469 90.7188 11.0781C90.25 10.5938 89.6016 10.3516 88.7734 10.3516C87.9922 10.3516 87.3359 10.625 86.8047 11.1719C86.2734 11.7031 86.0078 12.3906 86.0078 13.2344V20.5H83.6875V13.3984ZM105.375 12.625V20.5H103.031V18.4844C102.609 19.1875 102.039 19.7422 101.32 20.1484C100.617 20.5547 99.8281 20.7578 98.9531 20.7578C98.1719 20.7578 97.4844 20.6094 96.8906 20.3125C96.2969 20 95.8281 19.5703 95.4844 19.0234C95.1406 18.4609 94.9688 17.8281 94.9688 17.125C94.9688 16.1094 95.2734 15.3047 95.8828 14.7109C96.4922 14.1172 97.3672 13.7891 98.5078 13.7266L101.742 13.4922C102.211 13.4609 102.539 13.3594 102.727 13.1875C102.93 13.0156 103.031 12.75 103.031 12.3906V12.3438C103.031 11.7031 102.773 11.1641 102.258 10.7266C101.742 10.2734 101.109 10.0469 100.359 10.0469C98.6094 10.0469 97.6484 10.7969 97.4766 12.2969H95.0625C95.1406 11.0625 95.6562 10.0781 96.6094 9.34375C97.5781 8.59375 98.8203 8.21875 100.336 8.21875C101.32 8.21875 102.188 8.40625 102.938 8.78125C103.703 9.15625 104.297 9.67969 104.719 10.3516C105.156 11.0078 105.375 11.7656 105.375 12.625ZM97.3359 17.0312C97.3359 17.5938 97.5469 18.0391 97.9688 18.3672C98.4062 18.6953 98.9922 18.8594 99.7266 18.8594C100.352 18.8594 100.914 18.7188 101.414 18.4375C101.914 18.1406 102.305 17.7422 102.586 17.2422C102.883 16.7422 103.031 16.1719 103.031 15.5312V15.1328L99.3281 15.3672C98 15.4609 97.3359 16.0156 97.3359 17.0312ZM106.836 3.69531H109.18V20.5H106.836V3.69531Z" fill="#382A00"></path></svg></a><nav aria-label="Main" class="_9fWxfa_nav"><button type="button" class="_9fWxfa_navItem" id="nav-trigger-0" aria-controls="nav-panel-0" aria-expanded="false">Repos<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="_9fWxfa_navChevron " style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></button><a href="#" class="_9fWxfa_navItem">Why Kern</a><a href="#" class="_9fWxfa_navItem">Status</a><button type="button" class="_9fWxfa_navItem" id="nav-trigger-3" aria-controls="nav-panel-3" aria-expanded="false">Resources<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="_9fWxfa_navChevron " style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></button><div class="_9fWxfa_menuLayer"><div class="_9fWxfa_menuBridge" style="pointer-events:none"></div><div class="_9fWxfa_menuCard" data-open="false" style="left:0;width:640px;height:0;pointer-events:none"><div class="_9fWxfa_panel" id="nav-panel-0" role="region" aria-labelledby="nav-trigger-0" inert="" aria-hidden="true" style="transform:translateX(0px);opacity:1;pointer-events:none"><div class="_9fWxfa_dropdownInner "><div class="_9fWxfa_dropdownList"><span class="_9fWxfa_groupLabel">Built for one owner</span><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-support.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Solo maintainers</span><span class="_9fWxfa_dropdownDesc">Host every repo on a domain you control, on infrastructure you can read.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-engineering.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Indie developers</span><span class="_9fWxfa_dropdownDesc">Ship without an org account, a seat count, or a terms change you did not read.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-solution-architects.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Small teams</span><span class="_9fWxfa_dropdownDesc">One admin mints write tokens per person and revokes them just as easily.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-product-operations.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Self-hosters</span><span class="_9fWxfa_dropdownDesc">One Worker, one D1 registry, one Durable Object per repo. That is the whole stack.</span></span></a></div></div></div><div class="_9fWxfa_panel" id="nav-panel-3" role="region" aria-labelledby="nav-trigger-3" inert="" aria-hidden="true" style="transform:translateX(16px);opacity:0;pointer-events:none"><div class="_9fWxfa_dropdownInner _9fWxfa_dropdownWide"><div class="_9fWxfa_dropdownList"><span class="_9fWxfa_groupLabel">Explore</span><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-blog.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Repos</span><span class="_9fWxfa_dropdownDesc">Browse public repos and clone them without an account.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-newsroom.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Status</span><span class="_9fWxfa_dropdownDesc">A health endpoint that actually tells the truth.</span></span></a><a href="/docs" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-docs.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Docs</span><span class="_9fWxfa_dropdownDesc">Tokens, scopes, and the wire protocol, in plain markdown.</span></span></a></div><a href="#" class="_9fWxfa_featured" tabindex="-1"><span class="_9fWxfa_groupLabel">Featured doc</span><span class="_9fWxfa_featuredArt"><img alt="" loading="lazy" width="390" height="150" decoding="async" data-nimg="1" style="color:transparent" srcSet="https://decimal.app/_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=640&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4 1x, /_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=828&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4 2x" src="https://decimal.app/_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=828&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span><span class="_9fWxfa_featuredText"><span class="_9fWxfa_featuredTitle">Run a forge on Cloudflare Workers</span><span class="_9fWxfa_featuredDesc">Why one Durable Object per repo is the right shape, and what a 64 MB push limit buys you.</span></span></span><span class="_9fWxfa_featuredCta">Read the docs <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></div></div></nav><div class="_9fWxfa_actions"><a href="/ui" class="IGBQEq_btn IGBQEq_sm">Sign in<span class="IGBQEq_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="/ui" class="qby11a_cta qby11a_sm" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div><button type="button" class="_9fWxfa_menuToggle" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"></path></svg></button></div><span class="_9fWxfa_navCh _9fWxfa_navChLeft" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 8 8" fill="none"><line x1="0" y1="4" x2="8" y2="4" stroke="currentColor"></line><line x1="4" y1="4" x2="4" y2="8" stroke="currentColor"></line></svg></span><span class="_9fWxfa_navCh _9fWxfa_navChRight" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 8 8" fill="none"><line x1="0" y1="4" x2="8" y2="4" stroke="currentColor"></line><line x1="4" y1="4" x2="4" y2="8" stroke="currentColor"></line></svg></span><div id="mobile-menu" class="_9fWxfa_mobilePanel "><nav class="_9fWxfa_mobileNav"><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Repos<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></a><div class="_9fWxfa_mobileSubNav"><a href="#" class="_9fWxfa_mobileSubItem">Solo maintainers</a><a href="#" class="_9fWxfa_mobileSubItem">Indie developers</a><a href="#" class="_9fWxfa_mobileSubItem">Small teams</a><a href="#" class="_9fWxfa_mobileSubItem">Self-hosters</a></div></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Why Kern</a></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Status</a></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Resources<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></a><div class="_9fWxfa_mobileSubNav"><a href="#" class="_9fWxfa_mobileSubItem">Repos</a><a href="#" class="_9fWxfa_mobileSubItem">Status</a><a href="/docs" class="_9fWxfa_mobileSubItem">Docs</a></div></div></nav><div class="_9fWxfa_mobileActions"><a href="/ui" class="_9fWxfa_mobileLogin">Sign in</a><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></header><main class="E0kJGG_home"><section class="gNeX-G_hero"><div class="gNeX-G_frame" aria-hidden="true"></div><div class="gNeX-G_textBlock"><a class="gNeX-G_announcement" href="#"><span class="gNeX-G_announcementTag">Changelog</span><span class="gNeX-G_announcementText">Public repos are live: anonymous clone and fetch, private ones stay invisible</span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg></a><h1 data-page-heading="hero" class="gNeX-G_headline">Your code,<!-- --> <span class="gNeX-G_headlineMuted">your forge.</span></h1><div class="gNeX-G_subtextCta"><p class="gNeX-G_subtext">Kern is a single-owner git forge that runs entirely on your own Cloudflare account: clone, push and fetch over real git Smart HTTP, keep private repos behind tokens, and open public repos to anonymous reads.</p><div class="gNeX-G_ctaRow"><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></div><div class="gNeX-G_product"><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><div class="gNeX-G_productStage"><div class="gNeX-G_productImage"><figure class="DFbwpq_figure"><div class="DFbwpq_player" style="padding:0;aspect-ratio:auto;background:transparent"><div style="background:#0d1117;color:#c9d1d9;border-radius:12px;font-family:'Geist Mono',ui-monospace,monospace;font-size:13px;line-height:24px;padding:24px 26px;text-align:left;overflow-x:auto;width:100%"><div style="color:#a2abb5"># public repos clone with no account</div><div><span style="color:#ffd84d">$</span> git clone https://kern.auxlo.xyz/ceraa.git</div><div style="color:#a2abb5">&nbsp;</div><div style="color:#a2abb5"># pushes need a write token as the password</div><div><span style="color:#ffd84d">$</span> git push origin main</div><div style="color:#a2abb5">Username for 'https://kern.auxlo.xyz': trey</div><div style="color:#a2abb5">Password for 'https://trey@kern.auxlo.xyz': kern_</div></div></div></figure></div></div></div></section><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><div class="PLqmTG_frame "><div class="PLqmTG_guides" aria-hidden="true"></div><div class="PLqmTG_content"><section class="nLpYKa_wall"><p class="nLpYKa_eyebrow">Works with the git you already use.</p><div class="nLpYKa_band"><div class="nLpYKa_viewport "><div class="nLpYKa_track"><div class="nLpYKa_seq"><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Granola case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/granola.svg" alt="Granola logo" style="width:114.90800000000002px;height:24.84px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/buildops.svg" alt="BuildOps logo" style="width:113.896px;height:21.528px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Omnea case study"><span class="nLpYKa_omnea" role="img" aria-label="Omnea logo"></span><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/signoz.svg" alt="SigNoz logo" style="width:100.74000000000001px;height:28.52px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/bigeye.svg" alt="Bigeye logo" style="width:98.808px;height:27.14px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/instrumental.svg" alt="Instrumental logo" style="width:145.728px;height:24.84px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/tealium.svg" alt="Tealium logo" style="width:137.724px;height:33.120000000000005px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Resilinc case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/resilinc.svg" alt="Resilinc logo" style="width:100.46400000000001px;height:41.86px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Guide case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/guide.svg" alt="Guide logo" style="width:95.40400000000001px;height:25.76px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/lucidworks.png" alt="Lucidworks logo" style="width:121.71600000000002px;height:17.48px"/></div></div><div class="nLpYKa_seq" aria-hidden="true"><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Granola case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/granola.svg" alt="Granola logo" style="width:114.90800000000002px;height:24.84px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/buildops.svg" alt="BuildOps logo" style="width:113.896px;height:21.528px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Omnea case study" tabindex="-1"><span class="nLpYKa_omnea" role="img" aria-label="Omnea logo"></span><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/signoz.svg" alt="SigNoz logo" style="width:100.74000000000001px;height:28.52px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/bigeye.svg" alt="Bigeye logo" style="width:98.808px;height:27.14px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/instrumental.svg" alt="Instrumental logo" style="width:145.728px;height:24.84px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/tealium.svg" alt="Tealium logo" style="width:137.724px;height:33.120000000000005px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Resilinc case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/resilinc.svg" alt="Resilinc logo" style="width:100.46400000000001px;height:41.86px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Guide case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/guide.svg" alt="Guide logo" style="width:95.40400000000001px;height:25.76px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/lucidworks.png" alt="Lucidworks logo" style="width:121.71600000000002px;height:17.48px"/></div></div></div></div></div></section></div></div><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><section id="how-it-works" class="vkgtWW_section vkgtWW_contextSection" aria-labelledby="context-heading"><div class="vkgtWW_contextCopy"><span class="vkgtWW_kicker">Plain git, everywhere</span><h2 id="context-heading">Any client.<br/> <span>No lock-in.</span></h2><p>Clone from a laptop, push from CI, mirror from anywhere. Public repos need no account at all; private repos take a Kern token as the password.</p><a class="vkgtWW_textLink" href="#">See the protocol <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_integrationGrid"><div><span>git clone</span></div><div><span>git push</span></div><div><span>CI runners</span></div><div><span>credential helpers</span></div><div><img src="https://decimal.app/logos/decimal-mark.svg" width="30" height="30" alt=""/><span>Kern</span></div><div><span>mirrors</span></div><div><span>any client</span></div></div></section><section class="vkgtWW_section vkgtWW_proofSection" aria-labelledby="proof-heading"><div class="vkgtWW_proofIntro"><div><span class="vkgtWW_kicker">Honest numbers</span><h2 id="proof-heading">Small numbers,<br/> <span>honestly stated.</span></h2></div><a class="vkgtWW_textLink" href="#">See it live <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_proofGrid"><a class="vkgtWW_proofCard" data-brand="granola" href="#"><div class="vkgtWW_proofBrand"><span role="img" aria-label="Granola" class="vkgtWW_customerLogo vkgtWW_granolaLogo"></span><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></div><div class="vkgtWW_metric">64 MB</div><h3>max push size, buffered end to end.</h3><p>Every push lands in one Durable Object; there is no queue in between.</p><span class="vkgtWW_proofLink">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></span></a><a class="vkgtWW_proofCard" data-brand="omnea" href="#"><div class="vkgtWW_proofBrand"><span role="img" aria-label="Omnea" class="vkgtWW_customerLogo vkgtWW_omneaLogo"></span><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></div><div class="vkgtWW_metric">1</div><h3>owner with full control. No org, no seats.</h3><p>One admin token mints repos and write tokens; nothing else is elevated.</p><span class="vkgtWW_proofLink">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></span></a></div></section><section class="vkgtWW_section undefined" aria-labelledby="trust-heading"><div class="vkgtWW_sectionIntro"><span class="vkgtWW_kicker">Built for trust</span><h2 id="trust-heading">Private by default.<br/> <span>Controlled by you.</span></h2><a class="vkgtWW_textLink" href="#">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_trustGrid"><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-network" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"></rect><rect x="2" y="16" width="6" height="6" rx="1"></rect><rect x="9" y="2" width="6" height="6" rx="1"></rect><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"></path><path d="M12 12V8"></path></svg><h3>Real git protocol</h3><p>Smart HTTP built from scratch: pkt-line, packfiles, upload-pack and receive-pack, verified end to end against real git.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-file-check-corner" aria-hidden="true"><path d="M10.5 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v6"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="m14 20 2 2 4-4"></path></svg><h3>Tokens, not accounts</h3><p>Write tokens are hashed at rest, scoped admin over write over read, and shown in plaintext exactly once.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg><h3>Anonymous read</h3><p>Public repos clone and fetch with no account at all; pushes always need a write token.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-lock-keyhole" aria-hidden="true"><circle cx="12" cy="16" r="1"></circle><rect x="3" y="10" width="18" height="12" rx="2"></rect><path d="M7 10V7a5 5 0 0 1 10 0v3"></path></svg><h3>Your domain, your rules</h3><p>Runs on your own Cloudflare account and domain. The source stays yours; nothing ships anywhere else.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shield-check" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></svg><h3>Silent on private repos</h3><p>A private repo answers the same not-found page to strangers; its existence is never disclosed.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-database" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5V19A9 3 0 0 0 21 19V5"></path><path d="M3 12A9 3 0 0 0 21 12"></path></svg><h3>One deploy</h3><p>One Worker, one D1 registry, one Durable Object per repo; deploys in seconds.</p></article></div></section><section class="vkgtWW_section vkgtWW_closing" aria-labelledby="closing-heading"><div class="vkgtWW_closingContent"><h2 id="closing-heading">Your repos.<br/>Your domain.</h2><div class="vkgtWW_closingActions"><a href="#" class="IGBQEq_btn">Read the docs<span class="IGBQEq_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open the dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></section></main><!--$--><!--/$--><footer class="nhiC3q_footer"><div class="nhiC3q_hline" aria-hidden="true"></div><div class="nhiC3q_frame"><div class="nhiC3q_grid"><div class="nhiC3q_col nhiC3q_brand"><a class="nhiC3q_logo" aria-label="Kern home" href="/"><svg width="111" height="24" viewBox="0 0 111 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="qdM01q_mark"><g class="qdM01q_gear"><path d="M15 1.33464V9.00065H24L22.6667 15.0007H15V24.0013L9 22.668V15.0007L0 15.0013L1.33333 9.00065H9V0L15 1.33464ZM12 8.00065C9.79086 8.00065 8 9.79151 8 12.0007C8.00018 14.2096 9.79097 16.0007 12 16.0007C14.209 16.0007 15.9998 14.2096 16 12.0007C16 9.79151 14.2091 8.00065 12 8.00065Z" fill="#F5B800"></path><path d="M21.6638 6.57806L16.2431 11.9987L22.6071 18.3627L17.4216 21.6625L12.0005 16.2414L5.63604 22.6058L2.33621 17.4204L7.75782 11.9987L1.3934 5.63525L6.57931 2.33496L12.0005 7.75611L18.364 1.39261L21.6638 6.57806ZM14.8284 9.17078C13.2663 7.60868 10.7337 7.60868 9.17157 9.17078C7.60971 10.7329 7.60955 13.2656 9.17157 14.8276C10.7336 16.3897 13.2663 16.3895 14.8284 14.8276C16.3905 13.2655 16.3905 10.7329 14.8284 9.17078Z" fill="#F5B800"></path></g><path d="M39.2891 4.89062C40.6641 4.89062 41.8672 5.22656 42.8984 5.89844C43.9297 6.57031 44.7344 7.51562 45.3125 8.73438C45.8906 9.9375 46.1797 11.3516 46.1797 12.9766C46.1797 14.4766 45.9141 15.7969 45.3828 16.9375C44.8516 18.0625 44.1016 18.9375 43.1328 19.5625C42.1641 20.1875 41.0391 20.5 39.7578 20.5H33.2422V4.89062H39.2891ZM35.5625 7.02344V18.3906H39.5234C40.8672 18.3906 41.9141 17.9141 42.6641 16.9609C43.4141 16.0078 43.7891 14.6797 43.7891 12.9766C43.7891 11.0859 43.375 9.625 42.5469 8.59375C41.7188 7.54688 40.5547 7.02344 39.0547 7.02344H35.5625ZM47.1484 14.4531C47.1484 13.1719 47.3828 12.0703 47.8516 11.1484C48.3203 10.2266 48.9766 9.51562 49.8203 9.01562C50.6797 8.51562 51.6953 8.26562 52.8672 8.26562C53.9922 8.26562 54.9922 8.53125 55.8672 9.0625C56.7422 9.57812 57.4219 10.2969 57.9062 11.2188C58.4062 12.125 58.6562 13.1641 58.6562 14.3359V15.0625H49.5625C49.7344 17.5156 50.8906 18.7422 53.0312 18.7422C53.8906 18.7422 54.5781 18.5547 55.0938 18.1797C55.6094 17.7891 55.9297 17.2656 56.0547 16.6094H58.5156C58 19.3281 56.1641 20.6875 53.0078 20.6875C51.8047 20.6875 50.7656 20.4375 49.8906 19.9375C49.0156 19.4219 48.3359 18.7031 47.8516 17.7812C47.3828 16.8438 47.1484 15.7344 47.1484 14.4531ZM52.8906 10.0938C50.9531 10.0938 49.8516 11.1797 49.5859 13.3516H56.1719C56.0938 12.3672 55.75 11.5781 55.1406 10.9844C54.5469 10.3906 53.7969 10.0938 52.8906 10.0938ZM59.625 14.4531C59.625 13.1875 59.8672 12.0859 60.3516 11.1484C60.8359 10.2109 61.5078 9.48438 62.3672 8.96875C63.2266 8.45312 64.2344 8.19531 65.3906 8.19531C66.4375 8.19531 67.3672 8.39844 68.1797 8.80469C68.9922 9.19531 69.6406 9.75781 70.125 10.4922C70.625 11.2109 70.9141 12.0703 70.9922 13.0703H68.6016C68.5703 12.1797 68.2656 11.4922 67.6875 11.0078C67.1094 10.5078 66.3438 10.2578 65.3906 10.2578C64.3125 10.2578 63.4766 10.625 62.8828 11.3594C62.3047 12.0938 62.0156 13.125 62.0156 14.4531C62.0156 15.7969 62.3125 16.8438 62.9062 17.5938C63.5 18.3281 64.3281 18.6953 65.3906 18.6953C66.3281 18.6953 67.0859 18.4688 67.6641 18.0156C68.2422 17.5625 68.5547 16.9219 68.6016 16.0938H70.9922C70.8516 17.5469 70.2734 18.6875 69.2578 19.5156C68.2422 20.3438 66.9531 20.7578 65.3906 20.7578C64.25 20.7578 63.2422 20.5 62.3672 19.9844C61.5078 19.4531 60.8359 18.7188 60.3516 17.7812C59.8672 16.8281 59.625 15.7188 59.625 14.4531ZM72.0078 4.60938H74.6797V6.90625H72.0078V4.60938ZM72.1719 8.5H74.5156V20.5H72.1719V8.5ZM83.6875 13.3984C83.6875 12.3203 83.4453 11.5469 82.9609 11.0781C82.4922 10.5938 81.8438 10.3516 81.0156 10.3516C80.2344 10.3516 79.5781 10.625 79.0469 11.1719C78.5312 11.7031 78.2734 12.3906 78.2734 13.2344V20.5H75.9297V8.5H78.2734V10.2578C78.6953 9.60156 79.2266 9.09375 79.8672 8.73438C80.5078 8.375 81.1641 8.19531 81.8359 8.19531C82.7266 8.19531 83.5078 8.42188 84.1797 8.875C84.8672 9.3125 85.3672 9.96094 85.6797 10.8203C86.0703 9.97656 86.625 9.32812 87.3438 8.875C88.0781 8.42188 88.8281 8.19531 89.5938 8.19531C90.7969 8.19531 91.7891 8.60156 92.5703 9.41406C93.3672 10.2109 93.7656 11.375 93.7656 12.9062V20.5H91.4453V13.3984C91.4453 12.3203 91.2031 11.5469 90.7188 11.0781C90.25 10.5938 89.6016 10.3516 88.7734 10.3516C87.9922 10.3516 87.3359 10.625 86.8047 11.1719C86.2734 11.7031 86.0078 12.3906 86.0078 13.2344V20.5H83.6875V13.3984ZM105.375 12.625V20.5H103.031V18.4844C102.609 19.1875 102.039 19.7422 101.32 20.1484C100.617 20.5547 99.8281 20.7578 98.9531 20.7578C98.1719 20.7578 97.4844 20.6094 96.8906 20.3125C96.2969 20 95.8281 19.5703 95.4844 19.0234C95.1406 18.4609 94.9688 17.8281 94.9688 17.125C94.9688 16.1094 95.2734 15.3047 95.8828 14.7109C96.4922 14.1172 97.3672 13.7891 98.5078 13.7266L101.742 13.4922C102.211 13.4609 102.539 13.3594 102.727 13.1875C102.93 13.0156 103.031 12.75 103.031 12.3906V12.3438C103.031 11.7031 102.773 11.1641 102.258 10.7266C101.742 10.2734 101.109 10.0469 100.359 10.0469C98.6094 10.0469 97.6484 10.7969 97.4766 12.2969H95.0625C95.1406 11.0625 95.6562 10.0781 96.6094 9.34375C97.5781 8.59375 98.8203 8.21875 100.336 8.21875C101.32 8.21875 102.188 8.40625 102.938 8.78125C103.703 9.15625 104.297 9.67969 104.719 10.3516C105.156 11.0078 105.375 11.7656 105.375 12.625ZM97.3359 17.0312C97.3359 17.5938 97.5469 18.0391 97.9688 18.3672C98.4062 18.6953 98.9922 18.8594 99.7266 18.8594C100.352 18.8594 100.914 18.7188 101.414 18.4375C101.914 18.1406 102.305 17.7422 102.586 17.2422C102.883 16.7422 103.031 16.1719 103.031 15.5312V15.1328L99.3281 15.3672C98 15.4609 97.3359 16.0156 97.3359 17.0312ZM106.836 3.69531H109.18V20.5H106.836V3.69531Z" fill="#382A00"></path></svg></a><p class="nhiC3q_tagline">A single-owner git forge on Cloudflare Workers.</p><div class="nhiC3q_socials"><a href="#" class="nhiC3q_social" aria-label="Kern on X" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.66l-5.214-6.817-5.966 6.817H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z"></path></svg></a><a href="#" class="nhiC3q_social" aria-label="Kern on LinkedIn" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"></path></svg></a><a href="#" class="nhiC3q_social" aria-label="Kern on GitHub" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path></svg></a></div></div><nav class="nhiC3q_col" aria-labelledby="footer-product"><p id="footer-product" class="nhiC3q_heading">Repos</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Protocol</a></li><li><a href="#" class="nhiC3q_link">Trust</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-solutions"><p id="footer-solutions" class="nhiC3q_heading">Resources</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Getting started</a></li><li><a href="#" class="nhiC3q_link">API reference</a></li><li><a href="#" class="nhiC3q_link">Engine internals</a></li><li><a href="#" class="nhiC3q_link">Changelog</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-resources"><p id="footer-resources" class="nhiC3q_heading">Resources</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Repos</a></li><li><a href="/docs" class="nhiC3q_link" target="_blank" rel="noopener noreferrer">Docs</a></li><li><a href="#" class="nhiC3q_link">Status</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-company"><p id="footer-company" class="nhiC3q_heading">Company</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Why Kern</a></li><li><a href="#" class="nhiC3q_link">About</a></li><li><a href="#" class="nhiC3q_link">Contact</a></li><li><a href="#" class="nhiC3q_link" target="_blank" rel="noopener noreferrer">Status</a></li></ul></nav><span class="nhiC3q_ch nhiC3q_chGridTL" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_ch nhiC3q_chGridTR" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span></div></div><div class="nhiC3q_hline" aria-hidden="true"></div><div class="nhiC3q_frame"><div class="nhiC3q_bottomBar"><span class="nhiC3q_ch nhiC3q_chBarTL" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_ch nhiC3q_chBarTR" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_status"><span class="nhiC3q_statusIcon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 32 32" fill="#11a946"><g class="nhiC3q_statusRing"><rect x="8.5" y="5.5" width="3" height="3"></rect><rect x="10" y="5.5" width="3" height="3"></rect><rect x="19" y="5.5" width="3" height="3"></rect><rect x="20.5" y="5.5" width="3" height="3"></rect><rect x="5.5" y="8.5" width="3" height="3"></rect><rect x="23.5" y="8.5" width="3" height="3"></rect><rect x="5.5" y="11.5" width="3" height="3"></rect><rect x="23.5" y="11.5" width="3" height="3"></rect><rect x="5.5" y="14.5" width="3" height="3"></rect><rect x="23.5" y="14.5" width="3" height="3"></rect><rect x="5.5" y="17.5" width="3" height="3"></rect><rect x="23.5" y="17.5" width="3" height="3"></rect><rect x="5.5" y="20.5" width="3" height="3"></rect><rect x="23.5" y="20.5" width="3" height="3"></rect><rect x="8.5" y="23.5" width="3" height="3"></rect><rect x="10" y="23.5" width="3" height="3"></rect><rect x="19" y="23.5" width="3" height="3"></rect><rect x="20.5" y="23.5" width="3" height="3"></rect></g><g class="nhiC3q_statusCore"><rect x="11.5" y="11.5" width="3" height="3"></rect><rect x="14.5" y="11.5" width="3" height="3"></rect><rect x="17.5" y="11.5" width="3" height="3"></rect><rect x="11.5" y="14.5" width="3" height="3"></rect><rect x="14.5" y="14.5" width="3" height="3"></rect><rect x="17.5" y="14.5" width="3" height="3"></rect><rect x="11.5" y="17.5" width="3" height="3"></rect><rect x="14.5" y="17.5" width="3" height="3"></rect><rect x="17.5" y="17.5" width="3" height="3"></rect></g></svg></span>All systems operational</span><span class="nhiC3q_copy">\xA9 2026 Kern. All rights reserved.</span><ul class="nhiC3q_legal"><li><a href="#" class="nhiC3q_legalLink">Privacy</a></li><li><a href="#" class="nhiC3q_legalLink">Terms</a></li><li><button type="button" class="nhiC3q_legalLink">Cookies</button></li></ul></div></div></footer></body></html<div class="nLpYKa_wall"><p class="nLpYKa_eyebrow">On this forge right now</p><div style="display:flex;gap:44px;align-items:center;justify-content:center;flex-wrap:wrap;padding:30px 0"><a href="/ceraa" style="font-family:'Geist Mono',ui-monospace,monospace;font-size:15px;text-decoration:none;color:#202020">ceraa</a><a href="/docs" style="font-family:'Geist Mono',ui-monospace,monospace;font-size:15px;text-decoration:none;color:#646464">docs</a><a href="/llms.txt" style="font-family:'Geist Mono',ui-monospace,monospace;font-size:15px;text-decoration:none;color:#646464">llms.txt</a><span style="font-family:'Geist Mono',ui-monospace,monospace;font-size:15px;text-decoration:none;color:#c4c4c4">your repo here</span></div></div><header class="_9fWxfa_header"><div class="_9fWxfa_inner"><a class="yhzQLG_trigger" aria-label="Kern home" href="/"><svg width="111" height="24" viewBox="0 0 111 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="qdM01q_mark"><g class="qdM01q_gear"><path d="M15 1.33464V9.00065H24L22.6667 15.0007H15V24.0013L9 22.668V15.0007L0 15.0013L1.33333 9.00065H9V0L15 1.33464ZM12 8.00065C9.79086 8.00065 8 9.79151 8 12.0007C8.00018 14.2096 9.79097 16.0007 12 16.0007C14.209 16.0007 15.9998 14.2096 16 12.0007C16 9.79151 14.2091 8.00065 12 8.00065Z" fill="#F5B800"></path><path d="M21.6638 6.57806L16.2431 11.9987L22.6071 18.3627L17.4216 21.6625L12.0005 16.2414L5.63604 22.6058L2.33621 17.4204L7.75782 11.9987L1.3934 5.63525L6.57931 2.33496L12.0005 7.75611L18.364 1.39261L21.6638 6.57806ZM14.8284 9.17078C13.2663 7.60868 10.7337 7.60868 9.17157 9.17078C7.60971 10.7329 7.60955 13.2656 9.17157 14.8276C10.7336 16.3897 13.2663 16.3895 14.8284 14.8276C16.3905 13.2655 16.3905 10.7329 14.8284 9.17078Z" fill="#F5B800"></path></g><path d="M39.2891 4.89062C40.6641 4.89062 41.8672 5.22656 42.8984 5.89844C43.9297 6.57031 44.7344 7.51562 45.3125 8.73438C45.8906 9.9375 46.1797 11.3516 46.1797 12.9766C46.1797 14.4766 45.9141 15.7969 45.3828 16.9375C44.8516 18.0625 44.1016 18.9375 43.1328 19.5625C42.1641 20.1875 41.0391 20.5 39.7578 20.5H33.2422V4.89062H39.2891ZM35.5625 7.02344V18.3906H39.5234C40.8672 18.3906 41.9141 17.9141 42.6641 16.9609C43.4141 16.0078 43.7891 14.6797 43.7891 12.9766C43.7891 11.0859 43.375 9.625 42.5469 8.59375C41.7188 7.54688 40.5547 7.02344 39.0547 7.02344H35.5625ZM47.1484 14.4531C47.1484 13.1719 47.3828 12.0703 47.8516 11.1484C48.3203 10.2266 48.9766 9.51562 49.8203 9.01562C50.6797 8.51562 51.6953 8.26562 52.8672 8.26562C53.9922 8.26562 54.9922 8.53125 55.8672 9.0625C56.7422 9.57812 57.4219 10.2969 57.9062 11.2188C58.4062 12.125 58.6562 13.1641 58.6562 14.3359V15.0625H49.5625C49.7344 17.5156 50.8906 18.7422 53.0312 18.7422C53.8906 18.7422 54.5781 18.5547 55.0938 18.1797C55.6094 17.7891 55.9297 17.2656 56.0547 16.6094H58.5156C58 19.3281 56.1641 20.6875 53.0078 20.6875C51.8047 20.6875 50.7656 20.4375 49.8906 19.9375C49.0156 19.4219 48.3359 18.7031 47.8516 17.7812C47.3828 16.8438 47.1484 15.7344 47.1484 14.4531ZM52.8906 10.0938C50.9531 10.0938 49.8516 11.1797 49.5859 13.3516H56.1719C56.0938 12.3672 55.75 11.5781 55.1406 10.9844C54.5469 10.3906 53.7969 10.0938 52.8906 10.0938ZM59.625 14.4531C59.625 13.1875 59.8672 12.0859 60.3516 11.1484C60.8359 10.2109 61.5078 9.48438 62.3672 8.96875C63.2266 8.45312 64.2344 8.19531 65.3906 8.19531C66.4375 8.19531 67.3672 8.39844 68.1797 8.80469C68.9922 9.19531 69.6406 9.75781 70.125 10.4922C70.625 11.2109 70.9141 12.0703 70.9922 13.0703H68.6016C68.5703 12.1797 68.2656 11.4922 67.6875 11.0078C67.1094 10.5078 66.3438 10.2578 65.3906 10.2578C64.3125 10.2578 63.4766 10.625 62.8828 11.3594C62.3047 12.0938 62.0156 13.125 62.0156 14.4531C62.0156 15.7969 62.3125 16.8438 62.9062 17.5938C63.5 18.3281 64.3281 18.6953 65.3906 18.6953C66.3281 18.6953 67.0859 18.4688 67.6641 18.0156C68.2422 17.5625 68.5547 16.9219 68.6016 16.0938H70.9922C70.8516 17.5469 70.2734 18.6875 69.2578 19.5156C68.2422 20.3438 66.9531 20.7578 65.3906 20.7578C64.25 20.7578 63.2422 20.5 62.3672 19.9844C61.5078 19.4531 60.8359 18.7188 60.3516 17.7812C59.8672 16.8281 59.625 15.7188 59.625 14.4531ZM72.0078 4.60938H74.6797V6.90625H72.0078V4.60938ZM72.1719 8.5H74.5156V20.5H72.1719V8.5ZM83.6875 13.3984C83.6875 12.3203 83.4453 11.5469 82.9609 11.0781C82.4922 10.5938 81.8438 10.3516 81.0156 10.3516C80.2344 10.3516 79.5781 10.625 79.0469 11.1719C78.5312 11.7031 78.2734 12.3906 78.2734 13.2344V20.5H75.9297V8.5H78.2734V10.2578C78.6953 9.60156 79.2266 9.09375 79.8672 8.73438C80.5078 8.375 81.1641 8.19531 81.8359 8.19531C82.7266 8.19531 83.5078 8.42188 84.1797 8.875C84.8672 9.3125 85.3672 9.96094 85.6797 10.8203C86.0703 9.97656 86.625 9.32812 87.3438 8.875C88.0781 8.42188 88.8281 8.19531 89.5938 8.19531C90.7969 8.19531 91.7891 8.60156 92.5703 9.41406C93.3672 10.2109 93.7656 11.375 93.7656 12.9062V20.5H91.4453V13.3984C91.4453 12.3203 91.2031 11.5469 90.7188 11.0781C90.25 10.5938 89.6016 10.3516 88.7734 10.3516C87.9922 10.3516 87.3359 10.625 86.8047 11.1719C86.2734 11.7031 86.0078 12.3906 86.0078 13.2344V20.5H83.6875V13.3984ZM105.375 12.625V20.5H103.031V18.4844C102.609 19.1875 102.039 19.7422 101.32 20.1484C100.617 20.5547 99.8281 20.7578 98.9531 20.7578C98.1719 20.7578 97.4844 20.6094 96.8906 20.3125C96.2969 20 95.8281 19.5703 95.4844 19.0234C95.1406 18.4609 94.9688 17.8281 94.9688 17.125C94.9688 16.1094 95.2734 15.3047 95.8828 14.7109C96.4922 14.1172 97.3672 13.7891 98.5078 13.7266L101.742 13.4922C102.211 13.4609 102.539 13.3594 102.727 13.1875C102.93 13.0156 103.031 12.75 103.031 12.3906V12.3438C103.031 11.7031 102.773 11.1641 102.258 10.7266C101.742 10.2734 101.109 10.0469 100.359 10.0469C98.6094 10.0469 97.6484 10.7969 97.4766 12.2969H95.0625C95.1406 11.0625 95.6562 10.0781 96.6094 9.34375C97.5781 8.59375 98.8203 8.21875 100.336 8.21875C101.32 8.21875 102.188 8.40625 102.938 8.78125C103.703 9.15625 104.297 9.67969 104.719 10.3516C105.156 11.0078 105.375 11.7656 105.375 12.625ZM97.3359 17.0312C97.3359 17.5938 97.5469 18.0391 97.9688 18.3672C98.4062 18.6953 98.9922 18.8594 99.7266 18.8594C100.352 18.8594 100.914 18.7188 101.414 18.4375C101.914 18.1406 102.305 17.7422 102.586 17.2422C102.883 16.7422 103.031 16.1719 103.031 15.5312V15.1328L99.3281 15.3672C98 15.4609 97.3359 16.0156 97.3359 17.0312ZM106.836 3.69531H109.18V20.5H106.836V3.69531Z" fill="#382A00"></path></svg></a><nav aria-label="Main" class="_9fWxfa_nav"><button type="button" class="_9fWxfa_navItem" id="nav-trigger-0" aria-controls="nav-panel-0" aria-expanded="false">Repos<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="_9fWxfa_navChevron " style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></button><a href="#" class="_9fWxfa_navItem">Why Kern</a><a href="#" class="_9fWxfa_navItem">Status</a><button type="button" class="_9fWxfa_navItem" id="nav-trigger-3" aria-controls="nav-panel-3" aria-expanded="false">Resources<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="_9fWxfa_navChevron " style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></button><div class="_9fWxfa_menuLayer"><div class="_9fWxfa_menuBridge" style="pointer-events:none"></div><div class="_9fWxfa_menuCard" data-open="false" style="left:0;width:640px;height:0;pointer-events:none"><div class="_9fWxfa_panel" id="nav-panel-0" role="region" aria-labelledby="nav-trigger-0" inert="" aria-hidden="true" style="transform:translateX(0px);opacity:1;pointer-events:none"><div class="_9fWxfa_dropdownInner "><div class="_9fWxfa_dropdownList"><span class="_9fWxfa_groupLabel">Built for one owner</span><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-support.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Solo maintainers</span><span class="_9fWxfa_dropdownDesc">Host every repo on a domain you control, on infrastructure you can read.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-engineering.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Indie developers</span><span class="_9fWxfa_dropdownDesc">Ship without an org account, a seat count, or a terms change you did not read.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-solution-architects.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Small teams</span><span class="_9fWxfa_dropdownDesc">One admin mints write tokens per person and revokes them just as easily.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-product-operations.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Self-hosters</span><span class="_9fWxfa_dropdownDesc">One Worker, one D1 registry, one Durable Object per repo. That is the whole stack.</span></span></a></div></div></div><div class="_9fWxfa_panel" id="nav-panel-3" role="region" aria-labelledby="nav-trigger-3" inert="" aria-hidden="true" style="transform:translateX(16px);opacity:0;pointer-events:none"><div class="_9fWxfa_dropdownInner _9fWxfa_dropdownWide"><div class="_9fWxfa_dropdownList"><span class="_9fWxfa_groupLabel">Explore</span><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-blog.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Repos</span><span class="_9fWxfa_dropdownDesc">Browse public repos and clone them without an account.</span></span></a><a href="#" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-newsroom.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Status</span><span class="_9fWxfa_dropdownDesc">A health endpoint that actually tells the truth.</span></span></a><a href="/docs" class="_9fWxfa_dropdownItem" tabindex="-1"><span class="_9fWxfa_dropdownIcon"><img alt="" loading="lazy" width="24" height="24" decoding="async" data-nimg="1" style="color:transparent" src="https://decimal.app/nav-docs.svg?dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span class="_9fWxfa_dropdownText"><span class="_9fWxfa_dropdownTitle">Docs</span><span class="_9fWxfa_dropdownDesc">Tokens, scopes, and the wire protocol, in plain markdown.</span></span></a></div><a href="#" class="_9fWxfa_featured" tabindex="-1"><span class="_9fWxfa_groupLabel">Featured doc</span><span class="_9fWxfa_featuredArt"><img alt="" loading="lazy" width="390" height="150" decoding="async" data-nimg="1" style="color:transparent" srcSet="https://decimal.app/_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=640&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4 1x, /_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=828&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4 2x" src="https://decimal.app/_next/image?url=%2Fblog-covers%2Fduotone-logo%2Fai.webp&amp;w=828&amp;q=75&amp;dpl=dpl_C8kNZCyrGkoz6BDvtyziKPMf1BL4"/></span><span><span class="_9fWxfa_featuredText"><span class="_9fWxfa_featuredTitle">Run a forge on Cloudflare Workers</span><span class="_9fWxfa_featuredDesc">Why one Durable Object per repo is the right shape, and what a 64 MB push limit buys you.</span></span></span><span class="_9fWxfa_featuredCta">Read the docs <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></div></div></nav><div class="_9fWxfa_actions"><a href="/ui" class="IGBQEq_btn IGBQEq_sm">Sign in<span class="IGBQEq_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="/ui" class="qby11a_cta qby11a_sm" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div><button type="button" class="_9fWxfa_menuToggle" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"></path></svg></button></div><span class="_9fWxfa_navCh _9fWxfa_navChLeft" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 8 8" fill="none"><line x1="0" y1="4" x2="8" y2="4" stroke="currentColor"></line><line x1="4" y1="4" x2="4" y2="8" stroke="currentColor"></line></svg></span><span class="_9fWxfa_navCh _9fWxfa_navChRight" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 8 8" fill="none"><line x1="0" y1="4" x2="8" y2="4" stroke="currentColor"></line><line x1="4" y1="4" x2="4" y2="8" stroke="currentColor"></line></svg></span><div id="mobile-menu" class="_9fWxfa_mobilePanel "><nav class="_9fWxfa_mobileNav"><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Repos<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></a><div class="_9fWxfa_mobileSubNav"><a href="#" class="_9fWxfa_mobileSubItem">Solo maintainers</a><a href="#" class="_9fWxfa_mobileSubItem">Indie developers</a><a href="#" class="_9fWxfa_mobileSubItem">Small teams</a><a href="#" class="_9fWxfa_mobileSubItem">Self-hosters</a></div></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Why Kern</a></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Status</a></div><div class="_9fWxfa_mobileNavGroup"><a href="#" class="_9fWxfa_mobileNavItem">Resources<svg width="16" height="16" viewBox="0 0 16 16" fill="none" style="flex-shrink:0" aria-hidden="true"><rect x="2.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7" y="9.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8.5" y="8" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10" y="6.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="11.5" y="5" width="1.5" height="1.5" fill="currentColor"></rect></svg></a><div class="_9fWxfa_mobileSubNav"><a href="#" class="_9fWxfa_mobileSubItem">Repos</a><a href="#" class="_9fWxfa_mobileSubItem">Status</a><a href="/docs" class="_9fWxfa_mobileSubItem">Docs</a></div></div></nav><div class="_9fWxfa_mobileActions"><a href="/ui" class="_9fWxfa_mobileLogin">Sign in</a><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></header><main class="E0kJGG_home"><section class="gNeX-G_hero"><div class="gNeX-G_frame" aria-hidden="true"></div><div class="gNeX-G_textBlock"><a class="gNeX-G_announcement" href="#"><span class="gNeX-G_announcementTag">Changelog</span><span class="gNeX-G_announcementText">Public repos are live: anonymous clone and fetch, private ones stay invisible</span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg></a><h1 data-page-heading="hero" class="gNeX-G_headline">Your code,<!-- --> <span class="gNeX-G_headlineMuted">your forge.</span></h1><div class="gNeX-G_subtextCta"><p class="gNeX-G_subtext">Kern is a single-owner git forge that runs entirely on your own Cloudflare account: clone, push and fetch over real git Smart HTTP, keep private repos behind tokens, and open public repos to anonymous reads.</p><div class="gNeX-G_ctaRow"><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></div><div class="gNeX-G_product"><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><div class="gNeX-G_productStage"><div class="gNeX-G_productImage"><figure class="DFbwpq_figure"><div class="DFbwpq_player" style="padding:0;aspect-ratio:auto;background:transparent"><div style="background:#0d1117;color:#c9d1d9;border-radius:12px;font-family:'Geist Mono',ui-monospace,monospace;font-size:13px;line-height:24px;padding:24px 26px;text-align:left;overflow-x:auto;width:100%"><div style="color:#a2abb5"># public repos clone with no account</div><div><span style="color:#ffd84d">$</span> git clone https://kern.auxlo.xyz/ceraa.git</div><div style="color:#a2abb5">&nbsp;</div><div style="color:#a2abb5"># pushes need a write token as the password</div><div><span style="color:#ffd84d">$</span> git push origin main</div><div style="color:#a2abb5">Username for 'https://kern.auxlo.xyz': trey</div><div style="color:#a2abb5">Password for 'https://trey@kern.auxlo.xyz': kern_</div></div></div></figure></div></div></div></section><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><div class="PLqmTG_frame "><div class="PLqmTG_guides" aria-hidden="true"></div><div class="PLqmTG_content"><section class="nLpYKa_wall"><p class="nLpYKa_eyebrow">Works with the git you already use.</p><div class="nLpYKa_band"><div class="nLpYKa_viewport "><div class="nLpYKa_track"><div class="nLpYKa_seq"><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Granola case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/granola.svg" alt="Granola logo" style="width:114.90800000000002px;height:24.84px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/buildops.svg" alt="BuildOps logo" style="width:113.896px;height:21.528px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Omnea case study"><span class="nLpYKa_omnea" role="img" aria-label="Omnea logo"></span><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/signoz.svg" alt="SigNoz logo" style="width:100.74000000000001px;height:28.52px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/bigeye.svg" alt="Bigeye logo" style="width:98.808px;height:27.14px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/instrumental.svg" alt="Instrumental logo" style="width:145.728px;height:24.84px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/tealium.svg" alt="Tealium logo" style="width:137.724px;height:33.120000000000005px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Resilinc case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/resilinc.svg" alt="Resilinc logo" style="width:100.46400000000001px;height:41.86px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Guide case study"><img class="nLpYKa_logo" src="https://decimal.app/logos/guide.svg" alt="Guide logo" style="width:95.40400000000001px;height:25.76px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/lucidworks.png" alt="Lucidworks logo" style="width:121.71600000000002px;height:17.48px"/></div></div><div class="nLpYKa_seq" aria-hidden="true"><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Granola case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/granola.svg" alt="Granola logo" style="width:114.90800000000002px;height:24.84px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/buildops.svg" alt="BuildOps logo" style="width:113.896px;height:21.528px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Omnea case study" tabindex="-1"><span class="nLpYKa_omnea" role="img" aria-label="Omnea logo"></span><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/signoz.svg" alt="SigNoz logo" style="width:100.74000000000001px;height:28.52px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/bigeye.svg" alt="Bigeye logo" style="width:98.808px;height:27.14px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/instrumental.svg" alt="Instrumental logo" style="width:145.728px;height:24.84px"/></div><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/tealium.svg" alt="Tealium logo" style="width:137.724px;height:33.120000000000005px"/></div><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Resilinc case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/resilinc.svg" alt="Resilinc logo" style="width:100.46400000000001px;height:41.86px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="#" class="nLpYKa_cell nLpYKa_linkCell" aria-label="Read the Guide case study" tabindex="-1"><img class="nLpYKa_logo" src="https://decimal.app/logos/guide.svg" alt="Guide logo" style="width:95.40400000000001px;height:25.76px"/><span class="nLpYKa_caseStudy">Clone it yourself<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="nLpYKa_caseArrow" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><div class="nLpYKa_cell"><img class="nLpYKa_logo" src="https://decimal.app/logos/lucidworks.png" alt="Lucidworks logo" style="width:121.71600000000002px;height:17.48px"/></div></div></div></div></div></section></div></div><div class="q3dwyW_divider q3dwyW_lineOnly" aria-hidden="true"><span class="q3dwyW_line q3dwyW_lineTop"></span><span class="q3dwyW_cross q3dwyW_crossTL"></span><span class="q3dwyW_cross q3dwyW_crossTR"></span></div><section id="how-it-works" class="vkgtWW_section vkgtWW_contextSection" aria-labelledby="context-heading"><div class="vkgtWW_contextCopy"><span class="vkgtWW_kicker">Plain git, everywhere</span><h2 id="context-heading">Any client.<br/> <span>No lock-in.</span></h2><p>Clone from a laptop, push from CI, mirror from anywhere. Public repos need no account at all; private repos take a Kern token as the password.</p><a class="vkgtWW_textLink" href="#">See the protocol <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_integrationGrid"><div><span>git clone</span></div><div><span>git push</span></div><div><span>CI runners</span></div><div><span>credential helpers</span></div><div><img src="https://decimal.app/logos/decimal-mark.svg" width="30" height="30" alt=""/><span>Kern</span></div><div><span>mirrors</span></div><div><span>any client</span></div></div></section><section class="vkgtWW_section vkgtWW_proofSection" aria-labelledby="proof-heading"><div class="vkgtWW_proofIntro"><div><span class="vkgtWW_kicker">Honest numbers</span><h2 id="proof-heading">Small numbers,<br/> <span>honestly stated.</span></h2></div><a class="vkgtWW_textLink" href="#">See it live <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_proofGrid"><a class="vkgtWW_proofCard" data-brand="granola" href="#"><div class="vkgtWW_proofBrand"><span role="img" aria-label="Granola" class="vkgtWW_customerLogo vkgtWW_granolaLogo"></span><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></div><div class="vkgtWW_metric">64 MB</div><h3>max push size, buffered end to end.</h3><p>Every push lands in one Durable Object; there is no queue in between.</p><span class="vkgtWW_proofLink">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></span></a><a class="vkgtWW_proofCard" data-brand="omnea" href="#"><div class="vkgtWW_proofBrand"><span role="img" aria-label="Omnea" class="vkgtWW_customerLogo vkgtWW_omneaLogo"></span><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></div><div class="vkgtWW_metric">1</div><h3>owner with full control. No org, no seats.</h3><p>One admin token mints repos and write tokens; nothing else is elevated.</p><span class="vkgtWW_proofLink">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></span></a></div></section><section class="vkgtWW_section undefined" aria-labelledby="trust-heading"><div class="vkgtWW_sectionIntro"><span class="vkgtWW_kicker">Built for trust</span><h2 id="trust-heading">Private by default.<br/> <span>Controlled by you.</span></h2><a class="vkgtWW_textLink" href="#">Read the docs <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg></a></div><div class="vkgtWW_trustGrid"><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-network" aria-hidden="true"><rect x="16" y="16" width="6" height="6" rx="1"></rect><rect x="2" y="16" width="6" height="6" rx="1"></rect><rect x="9" y="2" width="6" height="6" rx="1"></rect><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"></path><path d="M12 12V8"></path></svg><h3>Real git protocol</h3><p>Smart HTTP built from scratch: pkt-line, packfiles, upload-pack and receive-pack, verified end to end against real git.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-file-check-corner" aria-hidden="true"><path d="M10.5 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v6"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="m14 20 2 2 4-4"></path></svg><h3>Tokens, not accounts</h3><p>Write tokens are hashed at rest, scoped admin over write over read, and shown in plaintext exactly once.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-eye" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg><h3>Anonymous read</h3><p>Public repos clone and fetch with no account at all; pushes always need a write token.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-lock-keyhole" aria-hidden="true"><circle cx="12" cy="16" r="1"></circle><rect x="3" y="10" width="18" height="12" rx="2"></rect><path d="M7 10V7a5 5 0 0 1 10 0v3"></path></svg><h3>Your domain, your rules</h3><p>Runs on your own Cloudflare account and domain. The source stays yours; nothing ships anywhere else.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shield-check" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></svg><h3>Silent on private repos</h3><p>A private repo answers the same not-found page to strangers; its existence is never disclosed.</p></article><article><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-database" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5V19A9 3 0 0 0 21 19V5"></path><path d="M3 12A9 3 0 0 0 21 12"></path></svg><h3>One deploy</h3><p>One Worker, one D1 registry, one Durable Object per repo; deploys in seconds.</p></article></div></section><section class="vkgtWW_section vkgtWW_closing" aria-labelledby="closing-heading"><div class="vkgtWW_closingContent"><h2 id="closing-heading">Your repos.<br/>Your domain.</h2><div class="vkgtWW_closingActions"><a href="#" class="IGBQEq_btn">Read the docs<span class="IGBQEq_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="IGBQEq_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a><a href="/ui" class="qby11a_cta" target="_blank" rel="noopener noreferrer">Open the dashboard<span class="qby11a_icon"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconChevron" style="flex-shrink:0" aria-hidden="true"><rect x="5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="8" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6.5" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg><svg width="16" height="16" viewBox="0 0 16 16" fill="none" class="qby11a_iconArrow" style="flex-shrink:0" aria-hidden="true"><rect x="7.5" y="2.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="4" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="5.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="12" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="6" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="4.5" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="3" y="7" width="1.5" height="1.5" fill="currentColor"></rect><rect x="10.5" y="8.5" width="1.5" height="1.5" fill="currentColor"></rect><rect x="9" y="10" width="1.5" height="1.5" fill="currentColor"></rect><rect x="7.5" y="11.5" width="1.5" height="1.5" fill="currentColor"></rect></svg></span></a></div></div></section></main><!--$--><!--/$--><footer class="nhiC3q_footer"><div class="nhiC3q_hline" aria-hidden="true"></div><div class="nhiC3q_frame"><div class="nhiC3q_grid"><div class="nhiC3q_col nhiC3q_brand"><a class="nhiC3q_logo" aria-label="Kern home" href="/"><svg width="111" height="24" viewBox="0 0 111 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="qdM01q_mark"><g class="qdM01q_gear"><path d="M15 1.33464V9.00065H24L22.6667 15.0007H15V24.0013L9 22.668V15.0007L0 15.0013L1.33333 9.00065H9V0L15 1.33464ZM12 8.00065C9.79086 8.00065 8 9.79151 8 12.0007C8.00018 14.2096 9.79097 16.0007 12 16.0007C14.209 16.0007 15.9998 14.2096 16 12.0007C16 9.79151 14.2091 8.00065 12 8.00065Z" fill="#F5B800"></path><path d="M21.6638 6.57806L16.2431 11.9987L22.6071 18.3627L17.4216 21.6625L12.0005 16.2414L5.63604 22.6058L2.33621 17.4204L7.75782 11.9987L1.3934 5.63525L6.57931 2.33496L12.0005 7.75611L18.364 1.39261L21.6638 6.57806ZM14.8284 9.17078C13.2663 7.60868 10.7337 7.60868 9.17157 9.17078C7.60971 10.7329 7.60955 13.2656 9.17157 14.8276C10.7336 16.3897 13.2663 16.3895 14.8284 14.8276C16.3905 13.2655 16.3905 10.7329 14.8284 9.17078Z" fill="#F5B800"></path></g><path d="M39.2891 4.89062C40.6641 4.89062 41.8672 5.22656 42.8984 5.89844C43.9297 6.57031 44.7344 7.51562 45.3125 8.73438C45.8906 9.9375 46.1797 11.3516 46.1797 12.9766C46.1797 14.4766 45.9141 15.7969 45.3828 16.9375C44.8516 18.0625 44.1016 18.9375 43.1328 19.5625C42.1641 20.1875 41.0391 20.5 39.7578 20.5H33.2422V4.89062H39.2891ZM35.5625 7.02344V18.3906H39.5234C40.8672 18.3906 41.9141 17.9141 42.6641 16.9609C43.4141 16.0078 43.7891 14.6797 43.7891 12.9766C43.7891 11.0859 43.375 9.625 42.5469 8.59375C41.7188 7.54688 40.5547 7.02344 39.0547 7.02344H35.5625ZM47.1484 14.4531C47.1484 13.1719 47.3828 12.0703 47.8516 11.1484C48.3203 10.2266 48.9766 9.51562 49.8203 9.01562C50.6797 8.51562 51.6953 8.26562 52.8672 8.26562C53.9922 8.26562 54.9922 8.53125 55.8672 9.0625C56.7422 9.57812 57.4219 10.2969 57.9062 11.2188C58.4062 12.125 58.6562 13.1641 58.6562 14.3359V15.0625H49.5625C49.7344 17.5156 50.8906 18.7422 53.0312 18.7422C53.8906 18.7422 54.5781 18.5547 55.0938 18.1797C55.6094 17.7891 55.9297 17.2656 56.0547 16.6094H58.5156C58 19.3281 56.1641 20.6875 53.0078 20.6875C51.8047 20.6875 50.7656 20.4375 49.8906 19.9375C49.0156 19.4219 48.3359 18.7031 47.8516 17.7812C47.3828 16.8438 47.1484 15.7344 47.1484 14.4531ZM52.8906 10.0938C50.9531 10.0938 49.8516 11.1797 49.5859 13.3516H56.1719C56.0938 12.3672 55.75 11.5781 55.1406 10.9844C54.5469 10.3906 53.7969 10.0938 52.8906 10.0938ZM59.625 14.4531C59.625 13.1875 59.8672 12.0859 60.3516 11.1484C60.8359 10.2109 61.5078 9.48438 62.3672 8.96875C63.2266 8.45312 64.2344 8.19531 65.3906 8.19531C66.4375 8.19531 67.3672 8.39844 68.1797 8.80469C68.9922 9.19531 69.6406 9.75781 70.125 10.4922C70.625 11.2109 70.9141 12.0703 70.9922 13.0703H68.6016C68.5703 12.1797 68.2656 11.4922 67.6875 11.0078C67.1094 10.5078 66.3438 10.2578 65.3906 10.2578C64.3125 10.2578 63.4766 10.625 62.8828 11.3594C62.3047 12.0938 62.0156 13.125 62.0156 14.4531C62.0156 15.7969 62.3125 16.8438 62.9062 17.5938C63.5 18.3281 64.3281 18.6953 65.3906 18.6953C66.3281 18.6953 67.0859 18.4688 67.6641 18.0156C68.2422 17.5625 68.5547 16.9219 68.6016 16.0938H70.9922C70.8516 17.5469 70.2734 18.6875 69.2578 19.5156C68.2422 20.3438 66.9531 20.7578 65.3906 20.7578C64.25 20.7578 63.2422 20.5 62.3672 19.9844C61.5078 19.4531 60.8359 18.7188 60.3516 17.7812C59.8672 16.8281 59.625 15.7188 59.625 14.4531ZM72.0078 4.60938H74.6797V6.90625H72.0078V4.60938ZM72.1719 8.5H74.5156V20.5H72.1719V8.5ZM83.6875 13.3984C83.6875 12.3203 83.4453 11.5469 82.9609 11.0781C82.4922 10.5938 81.8438 10.3516 81.0156 10.3516C80.2344 10.3516 79.5781 10.625 79.0469 11.1719C78.5312 11.7031 78.2734 12.3906 78.2734 13.2344V20.5H75.9297V8.5H78.2734V10.2578C78.6953 9.60156 79.2266 9.09375 79.8672 8.73438C80.5078 8.375 81.1641 8.19531 81.8359 8.19531C82.7266 8.19531 83.5078 8.42188 84.1797 8.875C84.8672 9.3125 85.3672 9.96094 85.6797 10.8203C86.0703 9.97656 86.625 9.32812 87.3438 8.875C88.0781 8.42188 88.8281 8.19531 89.5938 8.19531C90.7969 8.19531 91.7891 8.60156 92.5703 9.41406C93.3672 10.2109 93.7656 11.375 93.7656 12.9062V20.5H91.4453V13.3984C91.4453 12.3203 91.2031 11.5469 90.7188 11.0781C90.25 10.5938 89.6016 10.3516 88.7734 10.3516C87.9922 10.3516 87.3359 10.625 86.8047 11.1719C86.2734 11.7031 86.0078 12.3906 86.0078 13.2344V20.5H83.6875V13.3984ZM105.375 12.625V20.5H103.031V18.4844C102.609 19.1875 102.039 19.7422 101.32 20.1484C100.617 20.5547 99.8281 20.7578 98.9531 20.7578C98.1719 20.7578 97.4844 20.6094 96.8906 20.3125C96.2969 20 95.8281 19.5703 95.4844 19.0234C95.1406 18.4609 94.9688 17.8281 94.9688 17.125C94.9688 16.1094 95.2734 15.3047 95.8828 14.7109C96.4922 14.1172 97.3672 13.7891 98.5078 13.7266L101.742 13.4922C102.211 13.4609 102.539 13.3594 102.727 13.1875C102.93 13.0156 103.031 12.75 103.031 12.3906V12.3438C103.031 11.7031 102.773 11.1641 102.258 10.7266C101.742 10.2734 101.109 10.0469 100.359 10.0469C98.6094 10.0469 97.6484 10.7969 97.4766 12.2969H95.0625C95.1406 11.0625 95.6562 10.0781 96.6094 9.34375C97.5781 8.59375 98.8203 8.21875 100.336 8.21875C101.32 8.21875 102.188 8.40625 102.938 8.78125C103.703 9.15625 104.297 9.67969 104.719 10.3516C105.156 11.0078 105.375 11.7656 105.375 12.625ZM97.3359 17.0312C97.3359 17.5938 97.5469 18.0391 97.9688 18.3672C98.4062 18.6953 98.9922 18.8594 99.7266 18.8594C100.352 18.8594 100.914 18.7188 101.414 18.4375C101.914 18.1406 102.305 17.7422 102.586 17.2422C102.883 16.7422 103.031 16.1719 103.031 15.5312V15.1328L99.3281 15.3672C98 15.4609 97.3359 16.0156 97.3359 17.0312ZM106.836 3.69531H109.18V20.5H106.836V3.69531Z" fill="#382A00"></path></svg></a><p class="nhiC3q_tagline">A single-owner git forge on Cloudflare Workers.</p><div class="nhiC3q_socials"><a href="#" class="nhiC3q_social" aria-label="Kern on X" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.66l-5.214-6.817-5.966 6.817H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z"></path></svg></a><a href="#" class="nhiC3q_social" aria-label="Kern on LinkedIn" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"></path></svg></a><a href="#" class="nhiC3q_social" aria-label="Kern on GitHub" target="_blank" rel="noopener noreferrer"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path></svg></a></div></div><nav class="nhiC3q_col" aria-labelledby="footer-product"><p id="footer-product" class="nhiC3q_heading">Repos</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Protocol</a></li><li><a href="#" class="nhiC3q_link">Trust</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-solutions"><p id="footer-solutions" class="nhiC3q_heading">Resources</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Getting started</a></li><li><a href="#" class="nhiC3q_link">API reference</a></li><li><a href="#" class="nhiC3q_link">Engine internals</a></li><li><a href="#" class="nhiC3q_link">Changelog</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-resources"><p id="footer-resources" class="nhiC3q_heading">Resources</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Repos</a></li><li><a href="/docs" class="nhiC3q_link" target="_blank" rel="noopener noreferrer">Docs</a></li><li><a href="#" class="nhiC3q_link">Status</a></li></ul></nav><nav class="nhiC3q_col" aria-labelledby="footer-company"><p id="footer-company" class="nhiC3q_heading">Company</p><ul class="nhiC3q_linkList"><li><a href="#" class="nhiC3q_link">Why Kern</a></li><li><a href="#" class="nhiC3q_link">About</a></li><li><a href="#" class="nhiC3q_link">Contact</a></li><li><a href="#" class="nhiC3q_link" target="_blank" rel="noopener noreferrer">Status</a></li></ul></nav><span class="nhiC3q_ch nhiC3q_chGridTL" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_ch nhiC3q_chGridTR" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span></div></div><div class="nhiC3q_hline" aria-hidden="true"></div><div class="nhiC3q_frame"><div class="nhiC3q_bottomBar"><span class="nhiC3q_ch nhiC3q_chBarTL" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_ch nhiC3q_chBarTR" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 9 9" fill="none"><line x1="0" y1="4.5" x2="9" y2="4.5" stroke="currentColor"></line><line x1="4.5" y1="0" x2="4.5" y2="9" stroke="currentColor"></line></svg></span><span class="nhiC3q_status"><span class="nhiC3q_statusIcon" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 32 32" fill="#11a946"><g class="nhiC3q_statusRing"><rect x="8.5" y="5.5" width="3" height="3"></rect><rect x="10" y="5.5" width="3" height="3"></rect><rect x="19" y="5.5" width="3" height="3"></rect><rect x="20.5" y="5.5" width="3" height="3"></rect><rect x="5.5" y="8.5" width="3" height="3"></rect><rect x="23.5" y="8.5" width="3" height="3"></rect><rect x="5.5" y="11.5" width="3" height="3"></rect><rect x="23.5" y="11.5" width="3" height="3"></rect><rect x="5.5" y="14.5" width="3" height="3"></rect><rect x="23.5" y="14.5" width="3" height="3"></rect><rect x="5.5" y="17.5" width="3" height="3"></rect><rect x="23.5" y="17.5" width="3" height="3"></rect><rect x="5.5" y="20.5" width="3" height="3"></rect><rect x="23.5" y="20.5" width="3" height="3"></rect><rect x="8.5" y="23.5" width="3" height="3"></rect><rect x="10" y="23.5" width="3" height="3"></rect><rect x="19" y="23.5" width="3" height="3"></rect><rect x="20.5" y="23.5" width="3" height="3"></rect></g><g class="nhiC3q_statusCore"><rect x="11.5" y="11.5" width="3" height="3"></rect><rect x="14.5" y="11.5" width="3" height="3"></rect><rect x="17.5" y="11.5" width="3" height="3"></rect><rect x="11.5" y="14.5" width="3" height="3"></rect><rect x="14.5" y="14.5" width="3" height="3"></rect><rect x="17.5" y="14.5" width="3" height="3"></rect><rect x="11.5" y="17.5" width="3" height="3"></rect><rect x="14.5" y="17.5" width="3" height="3"></rect><rect x="17.5" y="17.5" width="3" height="3"></rect></g></svg></span>All systems operational</span><span class="nhiC3q_copy">\xA9 2026 Kern. All rights reserved.</span><ul class="nhiC3q_legal"><li><a href="#" class="nhiC3q_legalLink">Privacy</a></li><li><a href="#" class="nhiC3q_legalLink">Terms</a></li><li><button type="button" class="nhiC3q_legalLink">Cookies</button></li></ul></div></div></footer></body></html>`;

// src/landing.ts
var LANDING = landing_default;

// src/ui.ts
var FONT_FACE = `
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/a440747434783fbe-s.3ykghqjb5ppsz.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/3aa4d934eba90e8b-s.0lmgotk6waklk.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/1ce0dcbf49a4d2fc-s.0ec3e76flwb9j.woff2")format("woff2");unicode-range:U+1F??}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/2edaebbda2e96a79-s.3l17ub4npw-5z.woff2")format("woff2");unicode-range:U+370-377,U+37A-37F,U+384-38A,U+38C,U+38E-3A1,U+3A3-3FF}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/704a14dc8309e245-s.2_16a3jj3m9yb.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/c88e89b5552bf96c-s.3xt4epvyjlv6l.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/234d9015b631dab9-s.p.10f31zp4gc5wb.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/5ce348bf30bf5439-s.27spqqad3wyeo.woff2")format("woff2");unicode-range:U+460-52F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/4fa387ec64143e14-s.3f4zuumv8svu0.woff2")format("woff2");unicode-range:U+301,U+400-45F,U+490-491,U+4B0-4B1,U+2116}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/6306c77e7c8268e4-s.34r5yzckw0h2s.woff2")format("woff2");unicode-range:U+2000-2001,U+2004-2008,U+200A,U+23B8-23BD,U+2500-259F}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/7d817b4c03b0c5f1-s.2jyz_zw3a8jit.woff2")format("woff2");unicode-range:U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-301,U+303-304,U+308-309,U+323,U+329,U+1EA0-1EF9,U+20AB}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/bbc41e54d2fcbd21-s.30bdpjkrtcces.woff2")format("woff2");unicode-range:U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Geist Mono;font-style:normal;font-weight:100 900;font-display:swap;src:url("https://decimal.app/_next/static/immutable/media/797e433ab948586e-s.p.1v5bejj26fx9h.woff2")format("woff2");unicode-range:U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`;
var CSS = `
:root { color-scheme: light; }
:root {
  --ink: #202020; --muted: #646464; --faint: #7a7a7a;
  --line: #e8e8e8; --line-strong: #c4c4c4;
  --wash: #fafafa; --accent: #ffd84d; --accent-deep: #f5b800;
  --marigold-ink: #8a6500; --marigold-wash: #fffdf0;
  --mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
a { color: inherit; }
body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; background: #fff; color: var(--ink); font-family: Inter, system-ui, -apple-system, sans-serif; font-size: 15px; line-height: 24px; -webkit-font-smoothing: antialiased; }
header { display: flex; align-items: center; gap: 24px; height: 64px; padding: 0 24px; border-bottom: 1px solid var(--line); }
.mark { font-weight: 600; font-size: 17px; letter-spacing: -0.02em; text-decoration: none; }
header nav { display: flex; gap: 20px; }
header nav a { font-size: 13px; text-decoration: none; color: var(--muted); }
header nav a.on { color: var(--ink); }
header nav a:hover { color: var(--ink); }
.grow { flex: 1; }
.btn { display: inline-flex; align-items: center; background: var(--accent); border: 1px solid var(--accent-deep); color: var(--ink); font: 500 13px/20px Inter, system-ui, sans-serif; padding: 7px 14px; border-radius: 8px; text-decoration: none; cursor: pointer; }
.btn:hover { background: #ffe36b; }
main { flex: 1; width: 100%; max-width: 1088px; margin: 0 auto; padding: 40px 24px 72px; }
main.narrow { max-width: 760px; }
h1 { font-size: 24px; line-height: 1.3; font-weight: 500; letter-spacing: -0.01em; margin: 0; }
.lede { color: var(--muted); font-size: 13px; margin: 6px 0 0; }
.meta { font-size: 12px; line-height: 16px; color: var(--faint); }
.panel { border: 1px solid var(--line); border-radius: 10px; background: #fff; }
.inline { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
input { font: 400 14px/20px Inter, system-ui, sans-serif; color: var(--ink); background: #fff; border: 1px solid var(--line-strong); border-radius: 8px; padding: 8px 12px; }
input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th { font-size: 12px; font-weight: 500; color: var(--faint); text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--line); }
td { padding: 12px 14px; border-bottom: 1px solid var(--line); vertical-align: top; }
tr:last-child td { border-bottom: none; }
td.c-name a { font-family: var(--mono); font-size: 13px; color: var(--ink); text-decoration: none; }
td.c-name a:hover { color: var(--accent-deep); }
.tag { display: inline-block; font-size: 12px; line-height: 18px; padding: 0 8px; border-radius: 99px; }
.tag.public { background: var(--marigold-wash); color: var(--marigold-ink); }
.tag.private { background: var(--wash); color: var(--faint); }
.copy { font-family: var(--mono); font-size: 13px; line-height: 20px; background: var(--wash); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; overflow-x: auto; white-space: pre-wrap; word-break: break-all; }
.empty { padding: 40px 14px; }
.empty p { margin: 0; font-weight: 500; }
footer { margin-top: auto; display: flex; gap: 20px; border-top: 1px solid var(--line); padding: 20px 24px; font-size: 13px; color: var(--muted); }
footer a { color: var(--muted); text-decoration: none; }
footer a:hover { color: var(--ink); }
.login-wrap { display: flex; justify-content: center; padding-top: 10vh; }
.card { width: 380px; padding: 28px; display: flex; flex-direction: column; gap: 12px; }
.card h1 { margin: 0; }
.docs h2 { font-size: 20px; font-weight: 500; letter-spacing: -0.01em; margin: 36px 0 8px; }
.docs h2:first-child { margin-top: 0; }
.docs p { margin: 8px 0; }
.docs ul { margin: 8px 0; padding-left: 20px; }
.docs li { margin: 4px 0; }
.docs pre { font-family: var(--mono); font-size: 13px; line-height: 20px; background: var(--wash); border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; overflow-x: auto; margin: 12px 0; }
.docs code { font-family: var(--mono); font-size: 13px; }
.docs p code, .docs li code { background: var(--wash); border: 1px solid var(--line); border-radius: 5px; padding: 1px 5px; }
@media (max-width: 640px) {
  header { padding: 0 16px; gap: 16px; }
  main { padding: 24px 16px 48px; }
  footer { flex-wrap: wrap; padding: 16px; }
}
`;
function chrome(title, body, opts = {}) {
  const reposLink = opts.active === "repos" ? '<a class="on" href="/ui">Repos</a>' : '<a href="/ui">Repos</a>';
  const docsLink = opts.active === "docs" ? '<a class="on" href="/docs">Docs</a>' : '<a href="/docs">Docs</a>';
  const cta = opts.cta === false ? "" : '<span class="btn">Sign in</span>';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} \xB7 Kern</title>
<style>${FONT_FACE}${CSS}</style>
</head>
<body>
<header>
  <a class="mark" href="/">Kern</a>
  <nav>${reposLink}${docsLink}</nav>
  <span class="grow"></span>
  ${cta}
</header>
${body}
<footer>
  <span>&copy; 2026 Kern</span>
  <a href="/docs">Docs</a>
  <a href="/llms.txt">llms.txt</a>
  <a href="/kern/health">status</a>
</footer>
</body>
</html>`;
}
function htmlResponse(page, status = 200) {
  return new Response(page, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
function escapeHtml(s) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function loginPage() {
  return htmlResponse(chrome("Sign in", `
<main class="narrow">
  <div class="login-wrap">
    <form method="post" action="/ui/login" class="panel card">
      <h1>Sign in</h1>
      <p class="lede" style="margin:0">Paste a Kern token. Admins mint them with <code style="font-family:var(--mono);font-size:13px">POST /kern/tokens</code>; the plaintext is shown once at mint time.</p>
      <input type="password" name="token" placeholder="kern token" autofocus required>
      <button class="btn">Sign in</button>
      <p class="meta" style="margin:0">New here? The <a href="/docs">docs</a> cover minting and scopes.</p>
    </form>
  </div>
</main>`, { cta: false }));
}
async function dashboard(c) {
  const repos = await listRepos(c.env);
  const isAdmin = c.get("token").scope === "admin";
  const rows = repos.map(
    (r) => `<tr><td class="c-name"><a href="/${escapeHtml(r.name)}">${escapeHtml(r.name)}</a></td><td>${r.is_private ? '<span class="tag private">private</span>' : '<span class="tag public">public</span>'}</td><td class="meta">${new Date(r.created_at * 1e3).toISOString().slice(0, 10)}</td><td class="meta">${escapeHtml(r.description || "")}</td></tr>`
  ).join("\n");
  const form = isAdmin ? `<form method="post" action="/ui/repos" class="inline">
  <input name="name" placeholder="repo name" style="width: 200px" required>
  <input name="description" placeholder="description (optional)" style="width: 320px">
  <button class="btn">Create repo</button>
</form>` : "";
  const pubCount = repos.filter((r) => !r.is_private).length;
  const summary = repos.length ? `${repos.length} repo${repos.length === 1 ? "" : "s"}, ${pubCount} public` : isAdmin ? "Create your first repo below." : "No repos visible yet.";
  const table = repos.length ? `<div class="panel" style="overflow-x:auto"><table>
<tr><th>repo</th><th>visibility</th><th>created</th><th>description</th></tr>
${rows}
</table></div>` : `<div class="panel empty"><p>No repos yet</p><p class="lede" style="font-weight:400">${isAdmin ? "Name it above; storage is created first, the registry entry second." : "Public repos are readable by anyone; private ones need a Kern token."}</p></div>`;
  return htmlResponse(chrome("Repos", `
<main>
  <h1>Repos</h1>
  <p class="lede">${summary}</p>
  ${form ? `<div class="panel" style="padding:16px;margin:20px 0 24px">${form}</div>` : ""}
  ${table}
</main>`, { active: "repos", cta: false }));
}
async function createRepoForm(c) {
  const form = await c.req.parseBody();
  const name = String(form.name ?? "").trim();
  const description = String(form.description ?? "").slice(0, 200);
  if (!REPO_NAME_RE.test(name)) {
    return c.text(`invalid repo name "${name}": use letters, digits, dot, dash, underscore`, 400);
  }
  if (await getRepo(c.env, name)) {
    return c.text(`repo "${name}" already exists`, 409);
  }
  try {
    await engineFor(c.env).create(name);
    await createRepo(c.env, name, description);
    await audit(c.env, "repo:create", `${name} by ${c.get("token").name}`);
  } catch (err2) {
    return c.text(`engine refused: ${err2.message}`, 502);
  }
  return c.redirect("/ui", 303);
}
async function login(c) {
  const form = await c.req.parseBody();
  const token = String(form.token ?? "");
  const row = await lookupToken(c.env, token);
  if (!row) return loginPage();
  c.header("Set-Cookie", `kern_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/`);
  return c.redirect("/ui", 303);
}
function docsMarkdown() {
  return `# Kern

Kern is a single-owner git forge running on Cloudflare Workers. Every
repository is private from birth; publishing is an explicit act, and nothing
here is pushed to any external git host.

Base URL: https://kern.auxlo.xyz

## Quickstart

\`\`\`
# is the forge up?
curl https://kern.auxlo.xyz/kern/health

# create a repo (admin credential required)
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"myrepo"}' https://kern.auxlo.xyz/kern/repos

# mint a token for git and API use; the plaintext is returned exactly once
curl -u admin:$ADMIN_TOKEN -H "Content-Type: application/json" \\
  -d '{"name":"me","scope":"write"}' https://kern.auxlo.xyz/kern/tokens

# use it
git clone https://me:<token>@kern.auxlo.xyz/myrepo.git
\`\`\`

## Authentication

Every credential resolves through one path in src/auth.ts. Three shapes are
accepted: a Bearer token on API routes, HTTP Basic where the token is the
password and the username is ignored (this is what git sends, and what the
admin credential requires), and the UI session cookie set by /ui/login.

The admin credential is the deployment-time ADMIN_TOKEN secret. It matches
only as a Basic password; a Bearer header carrying it does not authenticate.
Scopes nest strictly: admin includes write, write includes read.

## Machine API

- GET /kern/health, no auth. Liveness, and which storage engine is live.
- POST /kern/repos, admin. Body {name, description}; 409 when the name is
  taken. Storage is created before the registry row, so the registry never
  claims a repo with nothing behind it.
- POST /kern/tokens, admin. Body {name, scope: read|write|admin, ttl seconds
  optional}. The plaintext appears exactly once in this response; there is no
  "show it again" endpoint by design.
- GET /kern/tokens, admin. Live tokens, hashes and metadata only.
- DELETE /kern/tokens/:id, admin. Revoke.
- PATCH /kern/repos/:name, admin. Body {is_private: boolean}. The only
  mutable repo property; see Visibility below.

## Git transport

Standard git Smart HTTP over HTTPS:

\`\`\`
git clone https://<user>:<token>@kern.auxlo.xyz/<repo>.git
\`\`\`

Routes: GET /<repo>.git/info/refs, POST /<repo>.git/git-upload-pack, and
POST /<repo>.git/git-receive-pack. Protocol v0 only: no side-band, no
multi_ack, no shallow, no ofs-delta. Fetches are full-closure, and a push is
buffered up to 64 MiB. An empty repository advertises no symref, so push your
first branch before cloning it elsewhere.

## Visibility

A repo is private from birth. PATCH /kern/repos/:name with
{"is_private":false} makes it public: anyone can then clone and fetch it with
no credential at all. Pushing stays a write-token act regardless of
visibility, and flips back to private are admin-only and audited.

## Web UI

/ui signs in with any live token. Admin tokens also see the repo creation
form.

## Storage model

One Durable Object (KernRepo) per repository holds that repo's object database
and refs in DO SQLite. A second Durable Object (KernRegistry) holds the
registry: repos, token hashes, and the audit log. The engine seam in
src/engine/index.ts is the swap point for storage.

## For agents

This page is served as markdown at /llms.txt, and at /docs when the request
prefers text/markdown or asks for ?format=md. Admin actions (repo create,
token mint, token revoke) are recorded in the registry's audit log.
`;
}
function mdToHtml(md) {
  const out = [];
  const buf = [];
  const flushProse = () => {
    if (buf.length) {
      out.push(`<p>${inline(buf.join(" "))}</p>`);
      buf.length = 0;
    }
  };
  let list = false;
  const flushList = () => {
    if (list) {
      out.push("</ul>");
      list = false;
    }
  };
  let inCode = false;
  const inline = (s) => escapeHtml(s).replace(/`([^`]+)`/g, "<code>$1</code>");
  for (const raw2 of md.split("\n")) {
    if (raw2.startsWith("```")) {
      flushProse();
      flushList();
      out.push(inCode ? "</pre>" : "<pre>");
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      out.push(escapeHtml(raw2));
      continue;
    }
    if (raw2.startsWith("## ")) {
      flushProse();
      flushList();
      out.push(`<h2>${inline(raw2.slice(3))}</h2>`);
      continue;
    }
    if (raw2.startsWith("# ")) {
      flushProse();
      flushList();
      out.push(`<h1>${inline(raw2.slice(2))}</h1>`);
      continue;
    }
    if (raw2.startsWith("- ")) {
      flushProse();
      if (!list) {
        out.push("<ul>");
        list = true;
      }
      out.push(`<li>${inline(raw2.slice(2))}</li>`);
      continue;
    }
    if (raw2.trim()) buf.push(raw2.trim());
    else {
      flushProse();
      flushList();
    }
  }
  flushProse();
  flushList();
  if (inCode) out.push("</pre>");
  return out.join("\n");
}
function docsPage() {
  return htmlResponse(chrome("Docs", `
<main class="narrow">
  <div class="docs">${mdToHtml(docsMarkdown())}</div>
</main>`, { active: "docs" }));
}
function docsText() {
  return new Response(docsMarkdown(), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" }
  });
}
async function repoPage(c) {
  const name = (c.req.param("repo") ?? "").replace(/\.git$/, "");
  const token = await resolveToken(c);
  const repo = await getRepo(c.env, name);
  if (!repo || repo.is_private && !token) return notFoundPage();
  const clone = `git clone https://kern.auxlo.xyz/${repo.name}.git`;
  const vis = repo.is_private ? '<p class="lede" style="font-weight:400">Reads need a Kern token.</p>' : '<p class="lede" style="font-weight:400">Anyone can clone or fetch this repo; pushes still need a write token.</p>';
  return htmlResponse(chrome(repo.name, `
<main class="narrow">
  <h1 style="font-family:var(--mono);font-size:20px">${escapeHtml(repo.name)}</h1>
  <p class="lede">${repo.is_private ? '<span class="tag private">private</span>' : '<span class="tag public">public</span>'} &middot; created ${new Date(repo.created_at * 1e3).toISOString().slice(0, 10)}</p>
  ${repo.description ? `<p style="margin:16px 0 0">${escapeHtml(repo.description)}</p>` : ""}
  <div class="panel" style="padding:16px;margin:24px 0">
    <p class="meta" style="margin:0 0 8px">Clone</p>
    <div class="copy">${escapeHtml(clone)}</div>
  </div>
  ${vis}
</main>`, { cta: !token }));
}
function notFoundPage() {
  return htmlResponse(chrome("Not found", `
<main class="narrow">
  <div class="panel empty"><p>No repo by that name</p><p class="lede" style="font-weight:400">It does not exist, or it is private. Private repos answer this same page to anonymous visitors.</p></div>
</main>`), 404);
}

// src/engine/store.ts
var OBJ_TYPE_NUM = { commit: 1, tree: 2, blob: 3, tag: 4 };
var OBJ_NUM_TYPE = { 1: "commit", 2: "tree", 3: "blob", 4: "tag" };
var ZERO_SHA = "0000000000000000000000000000000000000000";
async function sha1Hex(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const all = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    all.set(p, off);
    off += p.length;
  }
  const digest = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// src/engine/dostore.ts
var CHUNK = 512 * 1024;
var DoStore = class {
  constructor(storage) {
    this.storage = storage;
  }
  storage;
  ensureSchema() {
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS objects (sha TEXT PRIMARY KEY, type TEXT NOT NULL, size INTEGER NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS chunks (sha TEXT NOT NULL, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (sha, seq))`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS refs (name TEXT PRIMARY KEY, sha TEXT NOT NULL)`);
    this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  }
  async putObject(type, data) {
    const sha = await sha1Hex([new TextEncoder().encode(`${type} ${data.length}\0`), data]);
    if (this.storage.sql.exec("SELECT 1 FROM objects WHERE sha = ?", sha).toArray().length) return sha;
    this.storage.sql.exec("INSERT INTO objects (sha, type, size) VALUES (?, ?, ?)", sha, type, data.length);
    for (let seq = 0; seq * CHUNK < data.length; seq++) {
      this.storage.sql.exec("INSERT INTO chunks (sha, seq, data) VALUES (?, ?, ?)", sha, seq, data.subarray(seq * CHUNK, (seq + 1) * CHUNK));
    }
    return sha;
  }
  async getObject(sha) {
    const meta = this.storage.sql.exec("SELECT type, size FROM objects WHERE sha = ?", sha).toArray();
    if (!meta.length) return null;
    const size = meta[0].size;
    const out = new Uint8Array(size);
    let off = 0;
    for (const row of this.storage.sql.exec("SELECT seq, data FROM chunks WHERE sha = ? ORDER BY seq", sha).toArray()) {
      out.set(new Uint8Array(row.data), off);
      off += row.data.byteLength;
    }
    if (off !== size) throw new Error(`object ${sha}: chunks cover ${off} of ${size} bytes`);
    return { type: meta[0].type, data: out };
  }
  async hasObject(sha) {
    return this.storage.sql.exec("SELECT 1 FROM objects WHERE sha = ?", sha).toArray().length > 0;
  }
  async listRefs() {
    const out = /* @__PURE__ */ new Map();
    for (const row of this.storage.sql.exec("SELECT name, sha FROM refs").toArray()) out.set(row.name, row.sha);
    return out;
  }
  async getRef(name) {
    const rows = this.storage.sql.exec("SELECT sha FROM refs WHERE name = ?", name).toArray();
    return rows.length ? rows[0].sha : null;
  }
  async setRef(name, sha) {
    if (sha === null) this.storage.sql.exec("DELETE FROM refs WHERE name = ?", name);
    else this.storage.sql.exec("INSERT INTO refs (name, sha) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET sha = excluded.sha", name, sha);
  }
  async getHead() {
    const rows = this.storage.sql.exec("SELECT value FROM meta WHERE key = 'head'").toArray();
    return rows.length ? rows[0].value : "refs/heads/main";
  }
};

// src/engine/packline.ts
function encodePkt(payload) {
  const bytes = typeof payload === "string" ? new TextEncoder().encode(payload) : payload;
  const len = bytes.length + 4;
  const head = len.toString(16).padStart(4, "0");
  const out = new Uint8Array(len);
  for (let i = 0; i < 4; i++) out[i] = head.charCodeAt(i);
  out.set(bytes, 4);
  return out;
}
var FLUSH_PKT = new Uint8Array([48, 48, 48, 48]);
function decodePktStream(body) {
  const pkts = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < body.length) {
    if (body.length - pos < 4) throw new Error("truncated pkt-line");
    const len = parseInt(decoder.decode(body.subarray(pos, pos + 4)), 16);
    if (Number.isNaN(len)) throw new Error(`bad pkt length at ${pos}`);
    if (len === 0) {
      pkts.push({ flush: true, data: new Uint8Array(0) });
      pos += 4;
      continue;
    }
    if (len < 4 || pos + len > body.length) throw new Error(`bad pkt length ${len} at ${pos}`);
    pkts.push({ flush: false, data: body.subarray(pos + 4, pos + len) });
    pos += len;
  }
  return pkts;
}
function decodeCommandSection(body) {
  const pkts = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < body.length) {
    if (body.length - pos < 4) throw new Error("truncated pkt-line");
    const len = parseInt(decoder.decode(body.subarray(pos, pos + 4)), 16);
    if (Number.isNaN(len)) throw new Error(`bad pkt length at ${pos}`);
    if (len === 0) return { pkts, restOffset: pos + 4 };
    if (len < 4 || pos + len > body.length) throw new Error(`bad pkt length ${len} at ${pos}`);
    pkts.push({ flush: false, data: body.subarray(pos + 4, pos + len) });
    pos += len;
  }
  throw new Error("command section not terminated by flush");
}
function splitCapabilities(line) {
  const decoder = new TextDecoder();
  const nul = line.indexOf(0);
  if (nul < 0) return { text: decoder.decode(line), caps: "" };
  return { text: decoder.decode(line.subarray(0, nul)), caps: decoder.decode(line.subarray(nul + 1)) };
}

// ../../../tmp/kern-build/node_modules/pako/dist/pako.mjs
var Z_FIXED$1 = 4;
var Z_BINARY = 0;
var Z_TEXT = 1;
var Z_UNKNOWN = 2;
function zero$1(buf) {
  let len = buf.length;
  while (--len >= 0) buf[len] = 0;
}
var STORED_BLOCK = 0;
var STATIC_TREES = 1;
var DYN_TREES = 2;
var LENGTH_CODES = 29;
var LITERALS = 256;
var L_CODES = 286;
var D_CODES = 30;
var BL_CODES = 19;
var HEAP_SIZE$1 = 573;
var MAX_BITS = 15;
var Buf_size = 16;
var MAX_BL_BITS = 7;
var END_BLOCK = 256;
var REP_3_6 = 16;
var REPZ_3_10 = 17;
var REPZ_11_138 = 18;
var extra_lbits = new Uint8Array([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0
]);
var extra_dbits = new Uint8Array([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13
]);
var extra_blbits = new Uint8Array([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  2,
  3,
  7
]);
var bl_order = new Uint8Array([
  16,
  17,
  18,
  0,
  8,
  7,
  9,
  6,
  10,
  5,
  11,
  4,
  12,
  3,
  13,
  2,
  14,
  1,
  15
]);
var DIST_CODE_LEN = 512;
var static_ltree = new Array(288 * 2);
zero$1(static_ltree);
var static_dtree = new Array(D_CODES * 2);
zero$1(static_dtree);
var _dist_code = new Array(DIST_CODE_LEN);
zero$1(_dist_code);
var _length_code = new Array(256);
zero$1(_length_code);
var base_length = new Array(LENGTH_CODES);
zero$1(base_length);
var base_dist = new Array(D_CODES);
zero$1(base_dist);
var StaticTreeDesc = class {
  constructor(static_tree, extra_bits, extra_base, elems, max_length) {
    this.static_tree = static_tree;
    this.extra_bits = extra_bits;
    this.extra_base = extra_base;
    this.elems = elems;
    this.max_length = max_length;
    this.has_stree = static_tree && static_tree.length;
  }
};
var static_l_desc;
var static_d_desc;
var static_bl_desc;
var TreeDesc = class {
  constructor(dyn_tree, stat_desc) {
    this.dyn_tree = dyn_tree;
    this.max_code = 0;
    this.stat_desc = stat_desc;
  }
};
var d_code = (dist) => {
  return dist < 256 ? _dist_code[dist] : _dist_code[256 + (dist >>> 7)];
};
var put_short = (s, w) => {
  s.pending_buf[s.pending++] = w & 255;
  s.pending_buf[s.pending++] = w >>> 8 & 255;
};
var send_bits = (s, value, length) => {
  if (s.bi_valid > Buf_size - length) {
    s.bi_buf |= value << s.bi_valid & 65535;
    put_short(s, s.bi_buf);
    s.bi_buf = value >> Buf_size - s.bi_valid;
    s.bi_valid += length - Buf_size;
  } else {
    s.bi_buf |= value << s.bi_valid & 65535;
    s.bi_valid += length;
  }
};
var send_code = (s, c, tree) => {
  send_bits(s, tree[c * 2], tree[c * 2 + 1]);
};
var bi_reverse = (code, len) => {
  let res = 0;
  do {
    res |= code & 1;
    code >>>= 1;
    res <<= 1;
  } while (--len > 0);
  return res >>> 1;
};
var bi_flush = (s) => {
  if (s.bi_valid === 16) {
    put_short(s, s.bi_buf);
    s.bi_buf = 0;
    s.bi_valid = 0;
  } else if (s.bi_valid >= 8) {
    s.pending_buf[s.pending++] = s.bi_buf & 255;
    s.bi_buf >>= 8;
    s.bi_valid -= 8;
  }
};
var gen_bitlen = (s, desc) => {
  const tree = desc.dyn_tree;
  const max_code = desc.max_code;
  const stree = desc.stat_desc.static_tree;
  const has_stree = desc.stat_desc.has_stree;
  const extra = desc.stat_desc.extra_bits;
  const base = desc.stat_desc.extra_base;
  const max_length = desc.stat_desc.max_length;
  let h;
  let n, m;
  let bits;
  let xbits;
  let f;
  let overflow = 0;
  for (bits = 0; bits <= MAX_BITS; bits++) s.bl_count[bits] = 0;
  tree[s.heap[s.heap_max] * 2 + 1] = 0;
  for (h = s.heap_max + 1; h < HEAP_SIZE$1; h++) {
    n = s.heap[h];
    bits = tree[tree[n * 2 + 1] * 2 + 1] + 1;
    if (bits > max_length) {
      bits = max_length;
      overflow++;
    }
    tree[n * 2 + 1] = bits;
    if (n > max_code) continue;
    s.bl_count[bits]++;
    xbits = 0;
    if (n >= base) xbits = extra[n - base];
    f = tree[n * 2];
    s.opt_len += f * (bits + xbits);
    if (has_stree) s.static_len += f * (stree[n * 2 + 1] + xbits);
  }
  if (overflow === 0) return;
  do {
    bits = max_length - 1;
    while (s.bl_count[bits] === 0) bits--;
    s.bl_count[bits]--;
    s.bl_count[bits + 1] += 2;
    s.bl_count[max_length]--;
    overflow -= 2;
  } while (overflow > 0);
  for (bits = max_length; bits !== 0; bits--) {
    n = s.bl_count[bits];
    while (n !== 0) {
      m = s.heap[--h];
      if (m > max_code) continue;
      if (tree[m * 2 + 1] !== bits) {
        s.opt_len += (bits - tree[m * 2 + 1]) * tree[m * 2];
        tree[m * 2 + 1] = bits;
      }
      n--;
    }
  }
};
var gen_codes = (tree, max_code, bl_count) => {
  const next_code = new Array(16);
  let code = 0;
  let bits;
  let n;
  for (bits = 1; bits <= MAX_BITS; bits++) {
    code = code + bl_count[bits - 1] << 1;
    next_code[bits] = code;
  }
  for (n = 0; n <= max_code; n++) {
    let len = tree[n * 2 + 1];
    if (len === 0) continue;
    tree[n * 2] = bi_reverse(next_code[len]++, len);
  }
};
var tr_static_init = () => {
  let n;
  let bits;
  let length;
  let code;
  let dist;
  const bl_count = new Array(16);
  length = 0;
  for (code = 0; code < LENGTH_CODES - 1; code++) {
    base_length[code] = length;
    for (n = 0; n < 1 << extra_lbits[code]; n++) _length_code[length++] = code;
  }
  _length_code[length - 1] = code;
  dist = 0;
  for (code = 0; code < 16; code++) {
    base_dist[code] = dist;
    for (n = 0; n < 1 << extra_dbits[code]; n++) _dist_code[dist++] = code;
  }
  dist >>= 7;
  for (; code < D_CODES; code++) {
    base_dist[code] = dist << 7;
    for (n = 0; n < 1 << extra_dbits[code] - 7; n++) _dist_code[256 + dist++] = code;
  }
  for (bits = 0; bits <= MAX_BITS; bits++) bl_count[bits] = 0;
  n = 0;
  while (n <= 143) {
    static_ltree[n * 2 + 1] = 8;
    n++;
    bl_count[8]++;
  }
  while (n <= 255) {
    static_ltree[n * 2 + 1] = 9;
    n++;
    bl_count[9]++;
  }
  while (n <= 279) {
    static_ltree[n * 2 + 1] = 7;
    n++;
    bl_count[7]++;
  }
  while (n <= 287) {
    static_ltree[n * 2 + 1] = 8;
    n++;
    bl_count[8]++;
  }
  gen_codes(static_ltree, 287, bl_count);
  for (n = 0; n < D_CODES; n++) {
    static_dtree[n * 2 + 1] = 5;
    static_dtree[n * 2] = bi_reverse(n, 5);
  }
  static_l_desc = new StaticTreeDesc(static_ltree, extra_lbits, 257, L_CODES, MAX_BITS);
  static_d_desc = new StaticTreeDesc(static_dtree, extra_dbits, 0, D_CODES, MAX_BITS);
  static_bl_desc = new StaticTreeDesc(new Array(0), extra_blbits, 0, BL_CODES, MAX_BL_BITS);
};
var init_block = (s) => {
  let n;
  for (n = 0; n < L_CODES; n++) s.dyn_ltree[n * 2] = 0;
  for (n = 0; n < D_CODES; n++) s.dyn_dtree[n * 2] = 0;
  for (n = 0; n < BL_CODES; n++) s.bl_tree[n * 2] = 0;
  s.dyn_ltree[END_BLOCK * 2] = 1;
  s.opt_len = s.static_len = 0;
  s.sym_next = s.matches = 0;
};
var bi_windup = (s) => {
  if (s.bi_valid > 8) put_short(s, s.bi_buf);
  else if (s.bi_valid > 0) s.pending_buf[s.pending++] = s.bi_buf;
  s.bi_buf = 0;
  s.bi_valid = 0;
};
var smaller = (tree, n, m, depth) => {
  const _n2 = n * 2;
  const _m2 = m * 2;
  return tree[_n2] < tree[_m2] || tree[_n2] === tree[_m2] && depth[n] <= depth[m];
};
var pqdownheap = (s, tree, k) => {
  const v = s.heap[k];
  let j = k << 1;
  while (j <= s.heap_len) {
    if (j < s.heap_len && smaller(tree, s.heap[j + 1], s.heap[j], s.depth)) j++;
    if (smaller(tree, v, s.heap[j], s.depth)) break;
    s.heap[k] = s.heap[j];
    k = j;
    j <<= 1;
  }
  s.heap[k] = v;
};
var compress_block = (s, ltree, dtree) => {
  let dist;
  let lc;
  let sx = 0;
  let code;
  let extra;
  if (s.sym_next !== 0) do {
    dist = s.pending_buf[s.sym_buf + sx++] & 255;
    dist += (s.pending_buf[s.sym_buf + sx++] & 255) << 8;
    lc = s.pending_buf[s.sym_buf + sx++];
    if (dist === 0) send_code(s, lc, ltree);
    else {
      code = _length_code[lc];
      send_code(s, code + LITERALS + 1, ltree);
      extra = extra_lbits[code];
      if (extra !== 0) {
        lc -= base_length[code];
        send_bits(s, lc, extra);
      }
      dist--;
      code = d_code(dist);
      send_code(s, code, dtree);
      extra = extra_dbits[code];
      if (extra !== 0) {
        dist -= base_dist[code];
        send_bits(s, dist, extra);
      }
    }
  } while (sx < s.sym_next);
  send_code(s, END_BLOCK, ltree);
};
var build_tree = (s, desc) => {
  const tree = desc.dyn_tree;
  const stree = desc.stat_desc.static_tree;
  const has_stree = desc.stat_desc.has_stree;
  const elems = desc.stat_desc.elems;
  let n, m;
  let max_code = -1;
  let node;
  s.heap_len = 0;
  s.heap_max = HEAP_SIZE$1;
  for (n = 0; n < elems; n++) if (tree[n * 2] !== 0) {
    s.heap[++s.heap_len] = max_code = n;
    s.depth[n] = 0;
  } else tree[n * 2 + 1] = 0;
  while (s.heap_len < 2) {
    node = s.heap[++s.heap_len] = max_code < 2 ? ++max_code : 0;
    tree[node * 2] = 1;
    s.depth[node] = 0;
    s.opt_len--;
    if (has_stree) s.static_len -= stree[node * 2 + 1];
  }
  desc.max_code = max_code;
  for (n = s.heap_len >> 1; n >= 1; n--) pqdownheap(s, tree, n);
  node = elems;
  do {
    n = s.heap[1];
    s.heap[1] = s.heap[s.heap_len--];
    pqdownheap(s, tree, 1);
    m = s.heap[1];
    s.heap[--s.heap_max] = n;
    s.heap[--s.heap_max] = m;
    tree[node * 2] = tree[n * 2] + tree[m * 2];
    s.depth[node] = (s.depth[n] >= s.depth[m] ? s.depth[n] : s.depth[m]) + 1;
    tree[n * 2 + 1] = tree[m * 2 + 1] = node;
    s.heap[1] = node++;
    pqdownheap(s, tree, 1);
  } while (s.heap_len >= 2);
  s.heap[--s.heap_max] = s.heap[1];
  gen_bitlen(s, desc);
  gen_codes(tree, max_code, s.bl_count);
};
var scan_tree = (s, tree, max_code) => {
  let n;
  let prevlen = -1;
  let curlen;
  let nextlen = tree[1];
  let count = 0;
  let max_count = 7;
  let min_count = 4;
  if (nextlen === 0) {
    max_count = 138;
    min_count = 3;
  }
  tree[(max_code + 1) * 2 + 1] = 65535;
  for (n = 0; n <= max_code; n++) {
    curlen = nextlen;
    nextlen = tree[(n + 1) * 2 + 1];
    if (++count < max_count && curlen === nextlen) continue;
    else if (count < min_count) s.bl_tree[curlen * 2] += count;
    else if (curlen !== 0) {
      if (curlen !== prevlen) s.bl_tree[curlen * 2]++;
      s.bl_tree[REP_3_6 * 2]++;
    } else if (count <= 10) s.bl_tree[REPZ_3_10 * 2]++;
    else s.bl_tree[REPZ_11_138 * 2]++;
    count = 0;
    prevlen = curlen;
    if (nextlen === 0) {
      max_count = 138;
      min_count = 3;
    } else if (curlen === nextlen) {
      max_count = 6;
      min_count = 3;
    } else {
      max_count = 7;
      min_count = 4;
    }
  }
};
var send_tree = (s, tree, max_code) => {
  let n;
  let prevlen = -1;
  let curlen;
  let nextlen = tree[1];
  let count = 0;
  let max_count = 7;
  let min_count = 4;
  if (nextlen === 0) {
    max_count = 138;
    min_count = 3;
  }
  for (n = 0; n <= max_code; n++) {
    curlen = nextlen;
    nextlen = tree[(n + 1) * 2 + 1];
    if (++count < max_count && curlen === nextlen) continue;
    else if (count < min_count) do
      send_code(s, curlen, s.bl_tree);
    while (--count !== 0);
    else if (curlen !== 0) {
      if (curlen !== prevlen) {
        send_code(s, curlen, s.bl_tree);
        count--;
      }
      send_code(s, REP_3_6, s.bl_tree);
      send_bits(s, count - 3, 2);
    } else if (count <= 10) {
      send_code(s, REPZ_3_10, s.bl_tree);
      send_bits(s, count - 3, 3);
    } else {
      send_code(s, REPZ_11_138, s.bl_tree);
      send_bits(s, count - 11, 7);
    }
    count = 0;
    prevlen = curlen;
    if (nextlen === 0) {
      max_count = 138;
      min_count = 3;
    } else if (curlen === nextlen) {
      max_count = 6;
      min_count = 3;
    } else {
      max_count = 7;
      min_count = 4;
    }
  }
};
var build_bl_tree = (s) => {
  let max_blindex;
  scan_tree(s, s.dyn_ltree, s.l_desc.max_code);
  scan_tree(s, s.dyn_dtree, s.d_desc.max_code);
  build_tree(s, s.bl_desc);
  for (max_blindex = BL_CODES - 1; max_blindex >= 3; max_blindex--) if (s.bl_tree[bl_order[max_blindex] * 2 + 1] !== 0) break;
  s.opt_len += 3 * (max_blindex + 1) + 5 + 5 + 4;
  return max_blindex;
};
var send_all_trees = (s, lcodes, dcodes, blcodes) => {
  let rank2;
  send_bits(s, lcodes - 257, 5);
  send_bits(s, dcodes - 1, 5);
  send_bits(s, blcodes - 4, 4);
  for (rank2 = 0; rank2 < blcodes; rank2++) send_bits(s, s.bl_tree[bl_order[rank2] * 2 + 1], 3);
  send_tree(s, s.dyn_ltree, lcodes - 1);
  send_tree(s, s.dyn_dtree, dcodes - 1);
};
var detect_data_type = (s) => {
  let block_mask = 4093624447;
  let n;
  for (n = 0; n <= 31; n++, block_mask >>>= 1) if (block_mask & 1 && s.dyn_ltree[n * 2] !== 0) return Z_BINARY;
  if (s.dyn_ltree[18] !== 0 || s.dyn_ltree[20] !== 0 || s.dyn_ltree[26] !== 0) return Z_TEXT;
  for (n = 32; n < LITERALS; n++) if (s.dyn_ltree[n * 2] !== 0) return Z_TEXT;
  return Z_BINARY;
};
var static_init_done = false;
var _tr_init = (s) => {
  if (!static_init_done) {
    tr_static_init();
    static_init_done = true;
  }
  s.l_desc = new TreeDesc(s.dyn_ltree, static_l_desc);
  s.d_desc = new TreeDesc(s.dyn_dtree, static_d_desc);
  s.bl_desc = new TreeDesc(s.bl_tree, static_bl_desc);
  s.bi_buf = 0;
  s.bi_valid = 0;
  init_block(s);
};
var _tr_stored_block = (s, buf, stored_len, last) => {
  send_bits(s, (STORED_BLOCK << 1) + (last ? 1 : 0), 3);
  bi_windup(s);
  put_short(s, stored_len);
  put_short(s, ~stored_len);
  if (stored_len) s.pending_buf.set(s.window.subarray(buf, buf + stored_len), s.pending);
  s.pending += stored_len;
};
var _tr_align = (s) => {
  send_bits(s, STATIC_TREES << 1, 3);
  send_code(s, END_BLOCK, static_ltree);
  bi_flush(s);
};
var _tr_flush_block = (s, buf, stored_len, last) => {
  let opt_lenb, static_lenb;
  let max_blindex = 0;
  if (s.level > 0) {
    if (s.strm.data_type === Z_UNKNOWN) s.strm.data_type = detect_data_type(s);
    build_tree(s, s.l_desc);
    build_tree(s, s.d_desc);
    max_blindex = build_bl_tree(s);
    opt_lenb = s.opt_len + 3 + 7 >>> 3;
    static_lenb = s.static_len + 3 + 7 >>> 3;
    if (static_lenb <= opt_lenb || s.strategy === Z_FIXED$1) opt_lenb = static_lenb;
  } else opt_lenb = static_lenb = stored_len + 5;
  if (stored_len + 4 <= opt_lenb && buf !== -1) _tr_stored_block(s, buf, stored_len, last);
  else if (s.strategy === Z_FIXED$1 || static_lenb === opt_lenb) {
    send_bits(s, (STATIC_TREES << 1) + (last ? 1 : 0), 3);
    compress_block(s, static_ltree, static_dtree);
  } else {
    send_bits(s, (DYN_TREES << 1) + (last ? 1 : 0), 3);
    send_all_trees(s, s.l_desc.max_code + 1, s.d_desc.max_code + 1, max_blindex + 1);
    compress_block(s, s.dyn_ltree, s.dyn_dtree);
  }
  init_block(s);
  if (last) bi_windup(s);
};
var _tr_tally = (s, dist, lc) => {
  s.pending_buf[s.sym_buf + s.sym_next++] = dist;
  s.pending_buf[s.sym_buf + s.sym_next++] = dist >> 8;
  s.pending_buf[s.sym_buf + s.sym_next++] = lc;
  if (dist === 0) s.dyn_ltree[lc * 2]++;
  else {
    s.matches++;
    dist--;
    s.dyn_ltree[(_length_code[lc] + LITERALS + 1) * 2]++;
    s.dyn_dtree[d_code(dist) * 2]++;
  }
  return s.sym_next === s.sym_end;
};
var adler32 = (adler, buf, len, pos) => {
  let s1 = adler & 65535 | 0, s2 = adler >>> 16 & 65535 | 0, n = 0;
  while (len !== 0) {
    n = len > 2e3 ? 2e3 : len;
    len -= n;
    do {
      s1 = s1 + buf[pos++] | 0;
      s2 = s2 + s1 | 0;
    } while (--n);
    s1 %= 65521;
    s2 %= 65521;
  }
  return s1 | s2 << 16 | 0;
};
var makeTable = () => {
  const table = new Uint32Array(256 * 8);
  let c;
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    table[n] = c;
  }
  for (let n = 0; n < 256; n++) {
    c = table[n];
    for (let k = 256; k < 256 * 8; k += 256) {
      c = table[c & 255] ^ c >>> 8;
      table[k + n] = c;
    }
  }
  return table;
};
var crcTable = makeTable();
var crc32 = (crc, buf, len, pos) => {
  const t = crcTable;
  const end = pos + len;
  let i = pos;
  crc ^= -1;
  for (const end8 = end - 7; i < end8; i += 8) {
    crc ^= buf[i] | buf[i + 1] << 8 | buf[i + 2] << 16 | buf[i + 3] << 24;
    crc = t[1792 + (crc & 255)] ^ t[1536 + (crc >>> 8 & 255)] ^ t[1280 + (crc >>> 16 & 255)] ^ t[1024 + (crc >>> 24)] ^ t[768 + buf[i + 4]] ^ t[512 + buf[i + 5]] ^ t[256 + buf[i + 6]] ^ t[buf[i + 7]];
  }
  for (; i < end; i++) crc = crc >>> 8 ^ t[(crc ^ buf[i]) & 255];
  return crc ^ -1;
};
var messages_default = {
  2: "need dictionary",
  1: "stream end",
  0: "",
  "-1": "file error",
  "-2": "stream error",
  "-3": "data error",
  "-4": "insufficient memory",
  "-5": "buffer error",
  "-6": "incompatible version"
};
var MAX_MEM_LEVEL = 9;
var HEAP_SIZE = 573;
var MIN_MATCH = 3;
var MAX_MATCH = 258;
var MIN_LOOKAHEAD = 262;
var PRESET_DICT = 32;
var INIT_STATE = 42;
var GZIP_STATE = 57;
var EXTRA_STATE = 69;
var NAME_STATE = 73;
var COMMENT_STATE = 91;
var HCRC_STATE = 103;
var BUSY_STATE = 113;
var FINISH_STATE = 666;
var BS_NEED_MORE = 1;
var BS_BLOCK_DONE = 2;
var BS_FINISH_STARTED = 3;
var BS_FINISH_DONE = 4;
var OS_CODE = 3;
var err = (strm, errorCode) => {
  strm.msg = messages_default[errorCode];
  return errorCode;
};
var rank = (f) => {
  return f * 2 - (f > 4 ? 9 : 0);
};
var zero = (buf) => {
  let len = buf.length;
  while (--len >= 0) buf[len] = 0;
};
var slide_hash = (s) => {
  let n, m;
  let p;
  let wsize = s.w_size;
  n = s.hash_size;
  p = n;
  do {
    m = s.head[--p];
    s.head[p] = m >= wsize ? m - wsize : 0;
  } while (--n);
  n = wsize;
  p = n;
  do {
    m = s.prev[--p];
    s.prev[p] = m >= wsize ? m - wsize : 0;
  } while (--n);
};
var HASH = (s, prev, data) => (prev << s.hash_shift ^ data) & s.hash_mask;
var INSERT_STRING = (s, str) => {
  let h;
  if (s.legacy_hash) h = s.ins_h = HASH(s, s.ins_h, s.window[str + MIN_MATCH - 1]);
  else {
    const w = s.window;
    const value = w[str] | w[str + 1] << 8 | w[str + 2] << 16 | w[str + 3] << 24;
    h = s.ins_h = Math.imul(value, 66521) + 66521 >>> 16 & s.hash_mask;
  }
  const hash_head = s.prev[str & s.w_mask] = s.head[h];
  s.head[h] = str;
  return hash_head;
};
var flush_pending = (strm) => {
  const s = strm.state;
  let len = s.pending;
  if (len > strm.avail_out) len = strm.avail_out;
  if (len === 0) return;
  strm.output.set(s.pending_buf.subarray(s.pending_out, s.pending_out + len), strm.next_out);
  strm.next_out += len;
  s.pending_out += len;
  strm.total_out += len;
  strm.avail_out -= len;
  s.pending -= len;
  if (s.pending === 0) s.pending_out = 0;
};
var flush_block_only = (s, last) => {
  _tr_flush_block(s, s.block_start >= 0 ? s.block_start : -1, s.strstart - s.block_start, last);
  s.block_start = s.strstart;
  flush_pending(s.strm);
};
var put_byte = (s, b) => {
  s.pending_buf[s.pending++] = b;
};
var putShortMSB = (s, b) => {
  s.pending_buf[s.pending++] = b >>> 8 & 255;
  s.pending_buf[s.pending++] = b & 255;
};
var read_buf = (strm, buf, start, size) => {
  let len = strm.avail_in;
  if (len > size) len = size;
  if (len === 0) return 0;
  strm.avail_in -= len;
  buf.set(strm.input.subarray(strm.next_in, strm.next_in + len), start);
  if (strm.state.wrap === 1) strm.adler = adler32(strm.adler, buf, len, start);
  else if (strm.state.wrap === 2) strm.adler = crc32(strm.adler, buf, len, start);
  strm.next_in += len;
  strm.total_in += len;
  return len;
};
var longest_match = (s, cur_match) => {
  let chain_length = s.max_chain_length;
  let scan = s.strstart;
  let match2;
  let len;
  let best_len = s.prev_length;
  let nice_match = s.nice_match;
  const limit = s.strstart > s.w_size - MIN_LOOKAHEAD ? s.strstart - (s.w_size - MIN_LOOKAHEAD) : 0;
  const _win = s.window;
  const wmask = s.w_mask;
  const prev = s.prev;
  const strend = s.strstart + MAX_MATCH;
  let scan_end1 = _win[scan + best_len - 1];
  let scan_end = _win[scan + best_len];
  if (s.prev_length >= s.good_match) chain_length >>= 2;
  if (nice_match > s.lookahead) nice_match = s.lookahead;
  do {
    match2 = cur_match;
    if (_win[match2 + best_len] !== scan_end || _win[match2 + best_len - 1] !== scan_end1 || _win[match2] !== _win[scan] || _win[++match2] !== _win[scan + 1]) continue;
    scan += 2;
    match2++;
    do
      ;
    while (_win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && scan < strend);
    len = MAX_MATCH - (strend - scan);
    scan = strend - MAX_MATCH;
    if (len > best_len) {
      s.match_start = cur_match;
      best_len = len;
      if (len >= nice_match) break;
      scan_end1 = _win[scan + best_len - 1];
      scan_end = _win[scan + best_len];
    }
  } while ((cur_match = prev[cur_match & wmask]) > limit && --chain_length !== 0);
  if (best_len <= s.lookahead) return best_len;
  return s.lookahead;
};
var fill_window = (s) => {
  const _w_size = s.w_size;
  let n, more, str;
  do {
    more = s.window_size - s.lookahead - s.strstart;
    if (s.strstart >= _w_size + (_w_size - MIN_LOOKAHEAD)) {
      s.window.set(s.window.subarray(_w_size, _w_size + _w_size - more), 0);
      s.match_start -= _w_size;
      s.strstart -= _w_size;
      s.block_start -= _w_size;
      if (s.insert > s.strstart) s.insert = s.strstart;
      slide_hash(s);
      more += _w_size;
    }
    if (s.strm.avail_in === 0) break;
    n = read_buf(s.strm, s.window, s.strstart + s.lookahead, more);
    s.lookahead += n;
    if (!s.legacy_hash) {
      if (s.lookahead + s.insert > MIN_MATCH) {
        str = s.strstart - s.insert;
        while (s.insert) {
          INSERT_STRING(s, str);
          str++;
          s.insert--;
          if (s.lookahead + s.insert <= MIN_MATCH) break;
        }
      }
    } else if (s.lookahead + s.insert >= MIN_MATCH) {
      str = s.strstart - s.insert;
      s.ins_h = s.window[str];
      s.ins_h = HASH(s, s.ins_h, s.window[str + 1]);
      while (s.insert) {
        INSERT_STRING(s, str);
        str++;
        s.insert--;
        if (s.lookahead + s.insert < MIN_MATCH) break;
      }
    }
  } while (s.lookahead < MIN_LOOKAHEAD && s.strm.avail_in !== 0);
};
var deflate_stored = (s, flush) => {
  let min_block = s.pending_buf_size - 5 > s.w_size ? s.w_size : s.pending_buf_size - 5;
  let len, left, have, last = 0;
  let used = s.strm.avail_in;
  do {
    len = 65535;
    have = s.bi_valid + 42 >> 3;
    if (s.strm.avail_out < have) break;
    have = s.strm.avail_out - have;
    left = s.strstart - s.block_start;
    if (len > left + s.strm.avail_in) len = left + s.strm.avail_in;
    if (len > have) len = have;
    if (len < min_block && (len === 0 && flush !== 4 || flush === 0 || len !== left + s.strm.avail_in)) break;
    last = flush === 4 && len === left + s.strm.avail_in ? 1 : 0;
    _tr_stored_block(s, 0, 0, last);
    s.pending_buf[s.pending - 4] = len;
    s.pending_buf[s.pending - 3] = len >> 8;
    s.pending_buf[s.pending - 2] = ~len;
    s.pending_buf[s.pending - 1] = ~len >> 8;
    flush_pending(s.strm);
    if (left) {
      if (left > len) left = len;
      s.strm.output.set(s.window.subarray(s.block_start, s.block_start + left), s.strm.next_out);
      s.strm.next_out += left;
      s.strm.avail_out -= left;
      s.strm.total_out += left;
      s.block_start += left;
      len -= left;
    }
    if (len) {
      read_buf(s.strm, s.strm.output, s.strm.next_out, len);
      s.strm.next_out += len;
      s.strm.avail_out -= len;
      s.strm.total_out += len;
    }
  } while (last === 0);
  used -= s.strm.avail_in;
  if (used) {
    if (used >= s.w_size) {
      s.matches = 2;
      s.window.set(s.strm.input.subarray(s.strm.next_in - s.w_size, s.strm.next_in), 0);
      s.strstart = s.w_size;
      s.insert = s.strstart;
    } else {
      if (s.window_size - s.strstart <= used) {
        s.strstart -= s.w_size;
        s.window.set(s.window.subarray(s.w_size, s.w_size + s.strstart), 0);
        if (s.matches < 2) s.matches++;
        if (s.insert > s.strstart) s.insert = s.strstart;
      }
      s.window.set(s.strm.input.subarray(s.strm.next_in - used, s.strm.next_in), s.strstart);
      s.strstart += used;
      s.insert += used > s.w_size - s.insert ? s.w_size - s.insert : used;
    }
    s.block_start = s.strstart;
  }
  if (s.high_water < s.strstart) s.high_water = s.strstart;
  if (last) return BS_FINISH_DONE;
  if (flush !== 0 && flush !== 4 && s.strm.avail_in === 0 && s.strstart === s.block_start) return BS_BLOCK_DONE;
  have = s.window_size - s.strstart;
  if (s.strm.avail_in > have && s.block_start >= s.w_size) {
    s.block_start -= s.w_size;
    s.strstart -= s.w_size;
    s.window.set(s.window.subarray(s.w_size, s.w_size + s.strstart), 0);
    if (s.matches < 2) s.matches++;
    have += s.w_size;
    if (s.insert > s.strstart) s.insert = s.strstart;
  }
  if (have > s.strm.avail_in) have = s.strm.avail_in;
  if (have) {
    read_buf(s.strm, s.window, s.strstart, have);
    s.strstart += have;
    s.insert += have > s.w_size - s.insert ? s.w_size - s.insert : have;
  }
  if (s.high_water < s.strstart) s.high_water = s.strstart;
  have = s.bi_valid + 42 >> 3;
  have = s.pending_buf_size - have > 65535 ? 65535 : s.pending_buf_size - have;
  min_block = have > s.w_size ? s.w_size : have;
  left = s.strstart - s.block_start;
  if (left >= min_block || (left || flush === 4) && flush !== 0 && s.strm.avail_in === 0 && left <= have) {
    len = left > have ? have : left;
    last = flush === 4 && s.strm.avail_in === 0 && len === left ? 1 : 0;
    _tr_stored_block(s, s.block_start, len, last);
    s.block_start += len;
    flush_pending(s.strm);
  }
  return last ? BS_FINISH_STARTED : BS_NEED_MORE;
};
var deflate_fast = (s, flush) => {
  let hash_head;
  let bflush;
  for (; ; ) {
    if (s.lookahead < MIN_LOOKAHEAD) {
      fill_window(s);
      if (s.lookahead < MIN_LOOKAHEAD && flush === 0) return BS_NEED_MORE;
      if (s.lookahead === 0) break;
    }
    hash_head = 0;
    if (s.lookahead >= MIN_MATCH) hash_head = INSERT_STRING(s, s.strstart);
    if (hash_head !== 0 && s.strstart - hash_head <= s.w_size - MIN_LOOKAHEAD) s.match_length = longest_match(s, hash_head);
    if (s.match_length >= MIN_MATCH) {
      bflush = _tr_tally(s, s.strstart - s.match_start, s.match_length - MIN_MATCH);
      s.lookahead -= s.match_length;
      if (s.match_length <= s.max_lazy_match && s.lookahead >= MIN_MATCH) {
        s.match_length--;
        do {
          s.strstart++;
          hash_head = INSERT_STRING(s, s.strstart);
        } while (--s.match_length !== 0);
        s.strstart++;
      } else {
        s.strstart += s.match_length;
        s.match_length = 0;
        if (s.legacy_hash) {
          s.ins_h = s.window[s.strstart];
          s.ins_h = HASH(s, s.ins_h, s.window[s.strstart + 1]);
        }
      }
    } else {
      bflush = _tr_tally(s, 0, s.window[s.strstart]);
      s.lookahead--;
      s.strstart++;
    }
    if (bflush) {
      flush_block_only(s, false);
      if (s.strm.avail_out === 0) return BS_NEED_MORE;
    }
  }
  s.insert = s.strstart < MIN_MATCH - 1 ? s.strstart : MIN_MATCH - 1;
  if (flush === 4) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) return BS_FINISH_STARTED;
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) return BS_NEED_MORE;
  }
  return BS_BLOCK_DONE;
};
var deflate_slow = (s, flush) => {
  let hash_head;
  let bflush;
  let max_insert;
  for (; ; ) {
    if (s.lookahead < MIN_LOOKAHEAD) {
      fill_window(s);
      if (s.lookahead < MIN_LOOKAHEAD && flush === 0) return BS_NEED_MORE;
      if (s.lookahead === 0) break;
    }
    hash_head = 0;
    if (s.lookahead >= MIN_MATCH) hash_head = INSERT_STRING(s, s.strstart);
    s.prev_length = s.match_length;
    s.prev_match = s.match_start;
    s.match_length = MIN_MATCH - 1;
    if (hash_head !== 0 && s.prev_length < s.max_lazy_match && s.strstart - hash_head <= s.w_size - MIN_LOOKAHEAD) {
      s.match_length = longest_match(s, hash_head);
      if (s.match_length <= 5 && (s.strategy === 1 || s.match_length === MIN_MATCH && s.strstart - s.match_start > 4096)) s.match_length = MIN_MATCH - 1;
    }
    if (s.prev_length >= MIN_MATCH && s.match_length <= s.prev_length) {
      max_insert = s.strstart + s.lookahead - MIN_MATCH;
      bflush = _tr_tally(s, s.strstart - 1 - s.prev_match, s.prev_length - MIN_MATCH);
      s.lookahead -= s.prev_length - 1;
      s.prev_length -= 2;
      do
        if (++s.strstart <= max_insert) hash_head = INSERT_STRING(s, s.strstart);
      while (--s.prev_length !== 0);
      s.match_available = 0;
      s.match_length = MIN_MATCH - 1;
      s.strstart++;
      if (bflush) {
        flush_block_only(s, false);
        if (s.strm.avail_out === 0) return BS_NEED_MORE;
      }
    } else if (s.match_available) {
      bflush = _tr_tally(s, 0, s.window[s.strstart - 1]);
      if (bflush)
        flush_block_only(s, false);
      s.strstart++;
      s.lookahead--;
      if (s.strm.avail_out === 0) return BS_NEED_MORE;
    } else {
      s.match_available = 1;
      s.strstart++;
      s.lookahead--;
    }
  }
  if (s.match_available) {
    bflush = _tr_tally(s, 0, s.window[s.strstart - 1]);
    s.match_available = 0;
  }
  s.insert = s.strstart < MIN_MATCH - 1 ? s.strstart : MIN_MATCH - 1;
  if (flush === 4) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) return BS_FINISH_STARTED;
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) return BS_NEED_MORE;
  }
  return BS_BLOCK_DONE;
};
var deflate_rle = (s, flush) => {
  let bflush;
  let prev;
  let scan, strend;
  const _win = s.window;
  for (; ; ) {
    if (s.lookahead <= MAX_MATCH) {
      fill_window(s);
      if (s.lookahead <= MAX_MATCH && flush === 0) return BS_NEED_MORE;
      if (s.lookahead === 0) break;
    }
    s.match_length = 0;
    if (s.lookahead >= MIN_MATCH && s.strstart > 0) {
      scan = s.strstart - 1;
      prev = _win[scan];
      if (prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan]) {
        strend = s.strstart + MAX_MATCH;
        do
          ;
        while (prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && scan < strend);
        s.match_length = MAX_MATCH - (strend - scan);
        if (s.match_length > s.lookahead) s.match_length = s.lookahead;
      }
    }
    if (s.match_length >= MIN_MATCH) {
      bflush = _tr_tally(s, 1, s.match_length - MIN_MATCH);
      s.lookahead -= s.match_length;
      s.strstart += s.match_length;
      s.match_length = 0;
    } else {
      bflush = _tr_tally(s, 0, s.window[s.strstart]);
      s.lookahead--;
      s.strstart++;
    }
    if (bflush) {
      flush_block_only(s, false);
      if (s.strm.avail_out === 0) return BS_NEED_MORE;
    }
  }
  s.insert = 0;
  if (flush === 4) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) return BS_FINISH_STARTED;
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) return BS_NEED_MORE;
  }
  return BS_BLOCK_DONE;
};
var deflate_huff = (s, flush) => {
  let bflush;
  for (; ; ) {
    if (s.lookahead === 0) {
      fill_window(s);
      if (s.lookahead === 0) {
        if (flush === 0) return BS_NEED_MORE;
        break;
      }
    }
    s.match_length = 0;
    bflush = _tr_tally(s, 0, s.window[s.strstart]);
    s.lookahead--;
    s.strstart++;
    if (bflush) {
      flush_block_only(s, false);
      if (s.strm.avail_out === 0) return BS_NEED_MORE;
    }
  }
  s.insert = 0;
  if (flush === 4) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) return BS_FINISH_STARTED;
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) return BS_NEED_MORE;
  }
  return BS_BLOCK_DONE;
};
var Config = class {
  constructor(good_length, max_lazy, nice_length, max_chain, func) {
    this.good_length = good_length;
    this.max_lazy = max_lazy;
    this.nice_length = nice_length;
    this.max_chain = max_chain;
    this.func = func;
  }
};
var configuration_table = [
  new Config(0, 0, 0, 0, deflate_stored),
  new Config(4, 4, 8, 4, deflate_fast),
  new Config(4, 5, 16, 8, deflate_fast),
  new Config(4, 6, 32, 32, deflate_fast),
  new Config(4, 4, 16, 16, deflate_slow),
  new Config(8, 16, 32, 32, deflate_slow),
  new Config(8, 16, 128, 128, deflate_slow),
  new Config(8, 32, 128, 256, deflate_slow),
  new Config(32, 128, 258, 1024, deflate_slow),
  new Config(32, 258, 258, 4096, deflate_slow)
];
var lm_init = (s) => {
  s.window_size = 2 * s.w_size;
  zero(s.head);
  s.max_lazy_match = configuration_table[s.level].max_lazy;
  s.good_match = configuration_table[s.level].good_length;
  s.nice_match = configuration_table[s.level].nice_length;
  s.max_chain_length = configuration_table[s.level].max_chain;
  s.strstart = 0;
  s.block_start = 0;
  s.lookahead = 0;
  s.insert = 0;
  s.match_length = s.prev_length = MIN_MATCH - 1;
  s.match_available = 0;
  s.ins_h = 0;
};
var DeflateState = class {
  constructor() {
    this.strm = null;
    this.status = 0;
    this.pending_buf = null;
    this.pending_buf_size = 0;
    this.pending_out = 0;
    this.pending = 0;
    this.wrap = 0;
    this.gzhead = null;
    this.gzindex = 0;
    this.method = 8;
    this.last_flush = -1;
    this.w_size = 0;
    this.w_bits = 0;
    this.w_mask = 0;
    this.window = null;
    this.window_size = 0;
    this.prev = null;
    this.head = null;
    this.ins_h = 0;
    this.legacy_hash = 0;
    this.hash_size = 0;
    this.hash_bits = 0;
    this.hash_mask = 0;
    this.hash_shift = 0;
    this.block_start = 0;
    this.match_length = 0;
    this.prev_match = 0;
    this.match_available = 0;
    this.strstart = 0;
    this.match_start = 0;
    this.lookahead = 0;
    this.prev_length = 0;
    this.max_chain_length = 0;
    this.max_lazy_match = 0;
    this.level = 0;
    this.strategy = 0;
    this.good_match = 0;
    this.nice_match = 0;
    this.dyn_ltree = new Uint16Array(HEAP_SIZE * 2);
    this.dyn_dtree = /* @__PURE__ */ new Uint16Array(122);
    this.bl_tree = /* @__PURE__ */ new Uint16Array(78);
    zero(this.dyn_ltree);
    zero(this.dyn_dtree);
    zero(this.bl_tree);
    this.l_desc = null;
    this.d_desc = null;
    this.bl_desc = null;
    this.bl_count = /* @__PURE__ */ new Uint16Array(16);
    this.heap = /* @__PURE__ */ new Uint16Array(573);
    zero(this.heap);
    this.heap_len = 0;
    this.heap_max = 0;
    this.depth = /* @__PURE__ */ new Uint16Array(573);
    zero(this.depth);
    this.sym_buf = 0;
    this.lit_bufsize = 0;
    this.sym_next = 0;
    this.sym_end = 0;
    this.opt_len = 0;
    this.static_len = 0;
    this.matches = 0;
    this.insert = 0;
    this.bi_buf = 0;
    this.bi_valid = 0;
  }
};
var deflateStateCheck = (strm) => {
  if (!strm) return 1;
  const s = strm.state;
  if (!s || s.strm !== strm || s.status !== INIT_STATE && s.status !== GZIP_STATE && s.status !== EXTRA_STATE && s.status !== NAME_STATE && s.status !== COMMENT_STATE && s.status !== HCRC_STATE && s.status !== BUSY_STATE && s.status !== FINISH_STATE) return 1;
  return 0;
};
var deflateResetKeep = (strm) => {
  if (deflateStateCheck(strm)) return err(strm, -2);
  strm.total_in = strm.total_out = 0;
  strm.data_type = 2;
  const s = strm.state;
  s.pending = 0;
  s.pending_out = 0;
  if (s.wrap < 0) s.wrap = -s.wrap;
  s.status = s.wrap === 2 ? GZIP_STATE : s.wrap ? INIT_STATE : BUSY_STATE;
  strm.adler = s.wrap === 2 ? 0 : 1;
  s.last_flush = -2;
  _tr_init(s);
  return 0;
};
var deflateReset = (strm) => {
  const ret = deflateResetKeep(strm);
  if (ret === 0) lm_init(strm.state);
  return ret;
};
var deflateInit2 = (strm, level, method, windowBits, memLevel, strategy, legacyHash) => {
  if (!strm) return -2;
  let wrap = 1;
  if (level === -1) level = 6;
  if (windowBits < 0) {
    wrap = 0;
    windowBits = -windowBits;
  } else if (windowBits > 15) {
    wrap = 2;
    windowBits -= 16;
  }
  if (memLevel < 1 || memLevel > MAX_MEM_LEVEL || method !== 8 || windowBits < 8 || windowBits > 15 || level < 0 || level > 9 || strategy < 0 || strategy > 4 || windowBits === 8 && wrap !== 1) return err(strm, -2);
  if (windowBits === 8) windowBits = 9;
  const s = new DeflateState();
  strm.state = s;
  s.strm = strm;
  s.status = INIT_STATE;
  s.wrap = wrap;
  s.gzhead = null;
  s.w_bits = windowBits;
  s.w_size = 1 << s.w_bits;
  s.w_mask = s.w_size - 1;
  s.legacy_hash = legacyHash ? 1 : 0;
  s.hash_bits = memLevel + 7;
  if (!s.legacy_hash && s.hash_bits < 15) s.hash_bits = 15;
  s.hash_size = 1 << s.hash_bits;
  s.hash_mask = s.hash_size - 1;
  s.hash_shift = ~~((s.hash_bits + MIN_MATCH - 1) / MIN_MATCH);
  s.window = new Uint8Array(s.w_size * 2);
  s.head = new Uint16Array(s.hash_size);
  s.prev = new Uint16Array(s.w_size);
  s.lit_bufsize = 1 << memLevel + 6;
  s.pending_buf_size = s.lit_bufsize * 4;
  s.pending_buf = new Uint8Array(s.pending_buf_size);
  s.sym_buf = s.lit_bufsize;
  s.sym_end = (s.lit_bufsize - 1) * 3;
  s.level = level;
  s.strategy = strategy;
  s.method = method;
  return deflateReset(strm);
};
var deflate$1 = (strm, flush) => {
  if (deflateStateCheck(strm) || flush > 5 || flush < 0) return strm ? err(strm, -2) : -2;
  const s = strm.state;
  if (!strm.output || strm.avail_in !== 0 && !strm.input || s.status === FINISH_STATE && flush !== 4) return err(strm, strm.avail_out === 0 ? -5 : -2);
  const old_flush = s.last_flush;
  s.last_flush = flush;
  if (s.pending !== 0) {
    flush_pending(strm);
    if (strm.avail_out === 0) {
      s.last_flush = -1;
      return 0;
    }
  } else if (strm.avail_in === 0 && rank(flush) <= rank(old_flush) && flush !== 4) return err(strm, -5);
  if (s.status === FINISH_STATE && strm.avail_in !== 0) return err(strm, -5);
  if (s.status === INIT_STATE && s.wrap === 0) s.status = BUSY_STATE;
  if (s.status === INIT_STATE) {
    let header = 8 + (s.w_bits - 8 << 4) << 8;
    let level_flags = -1;
    if (s.strategy >= 2 || s.level < 2) level_flags = 0;
    else if (s.level < 6) level_flags = 1;
    else if (s.level === 6) level_flags = 2;
    else level_flags = 3;
    header |= level_flags << 6;
    if (s.strstart !== 0) header |= PRESET_DICT;
    header += 31 - header % 31;
    putShortMSB(s, header);
    if (s.strstart !== 0) {
      putShortMSB(s, strm.adler >>> 16);
      putShortMSB(s, strm.adler & 65535);
    }
    strm.adler = 1;
    s.status = BUSY_STATE;
    flush_pending(strm);
    if (s.pending !== 0) {
      s.last_flush = -1;
      return 0;
    }
  }
  if (s.status === GZIP_STATE) {
    strm.adler = 0;
    put_byte(s, 31);
    put_byte(s, 139);
    put_byte(s, 8);
    if (!s.gzhead) {
      put_byte(s, 0);
      put_byte(s, 0);
      put_byte(s, 0);
      put_byte(s, 0);
      put_byte(s, 0);
      put_byte(s, s.level === 9 ? 2 : s.strategy >= 2 || s.level < 2 ? 4 : 0);
      put_byte(s, OS_CODE);
      s.status = BUSY_STATE;
      flush_pending(strm);
      if (s.pending !== 0) {
        s.last_flush = -1;
        return 0;
      }
    } else {
      put_byte(s, (s.gzhead.text ? 1 : 0) + (s.gzhead.hcrc ? 2 : 0) + (!s.gzhead.extra ? 0 : 4) + (!s.gzhead.name ? 0 : 8) + (!s.gzhead.comment ? 0 : 16));
      put_byte(s, s.gzhead.time & 255);
      put_byte(s, s.gzhead.time >> 8 & 255);
      put_byte(s, s.gzhead.time >> 16 & 255);
      put_byte(s, s.gzhead.time >> 24 & 255);
      put_byte(s, s.level === 9 ? 2 : s.strategy >= 2 || s.level < 2 ? 4 : 0);
      put_byte(s, s.gzhead.os & 255);
      if (s.gzhead.extra && s.gzhead.extra.length) {
        put_byte(s, s.gzhead.extra.length & 255);
        put_byte(s, s.gzhead.extra.length >> 8 & 255);
      }
      if (s.gzhead.hcrc) strm.adler = crc32(strm.adler, s.pending_buf, s.pending, 0);
      s.gzindex = 0;
      s.status = EXTRA_STATE;
    }
  }
  if (s.status === EXTRA_STATE) {
    if (s.gzhead.extra) {
      let beg = s.pending;
      let left = (s.gzhead.extra.length & 65535) - s.gzindex;
      while (s.pending + left > s.pending_buf_size) {
        let copy = s.pending_buf_size - s.pending;
        s.pending_buf.set(s.gzhead.extra.subarray(s.gzindex, s.gzindex + copy), s.pending);
        s.pending = s.pending_buf_size;
        if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
        s.gzindex += copy;
        flush_pending(strm);
        if (s.pending !== 0) {
          s.last_flush = -1;
          return 0;
        }
        beg = 0;
        left -= copy;
      }
      let gzhead_extra = new Uint8Array(s.gzhead.extra);
      s.pending_buf.set(gzhead_extra.subarray(s.gzindex, s.gzindex + left), s.pending);
      s.pending += left;
      if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
      s.gzindex = 0;
    }
    s.status = NAME_STATE;
  }
  if (s.status === NAME_STATE) {
    if (s.gzhead.name) {
      let beg = s.pending;
      let val;
      do {
        if (s.pending === s.pending_buf_size) {
          if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
          flush_pending(strm);
          if (s.pending !== 0) {
            s.last_flush = -1;
            return 0;
          }
          beg = 0;
        }
        if (s.gzindex < s.gzhead.name.length) val = s.gzhead.name.charCodeAt(s.gzindex++) & 255;
        else val = 0;
        put_byte(s, val);
      } while (val !== 0);
      if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
      s.gzindex = 0;
    }
    s.status = COMMENT_STATE;
  }
  if (s.status === COMMENT_STATE) {
    if (s.gzhead.comment) {
      let beg = s.pending;
      let val;
      do {
        if (s.pending === s.pending_buf_size) {
          if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
          flush_pending(strm);
          if (s.pending !== 0) {
            s.last_flush = -1;
            return 0;
          }
          beg = 0;
        }
        if (s.gzindex < s.gzhead.comment.length) val = s.gzhead.comment.charCodeAt(s.gzindex++) & 255;
        else val = 0;
        put_byte(s, val);
      } while (val !== 0);
      if (s.gzhead.hcrc && s.pending > beg) strm.adler = crc32(strm.adler, s.pending_buf, s.pending - beg, beg);
    }
    s.status = HCRC_STATE;
  }
  if (s.status === HCRC_STATE) {
    if (s.gzhead.hcrc) {
      if (s.pending + 2 > s.pending_buf_size) {
        flush_pending(strm);
        if (s.pending !== 0) {
          s.last_flush = -1;
          return 0;
        }
      }
      put_byte(s, strm.adler & 255);
      put_byte(s, strm.adler >> 8 & 255);
      strm.adler = 0;
    }
    s.status = BUSY_STATE;
    flush_pending(strm);
    if (s.pending !== 0) {
      s.last_flush = -1;
      return 0;
    }
  }
  if (strm.avail_in !== 0 || s.lookahead !== 0 || flush !== 0 && s.status !== FINISH_STATE) {
    let bstate = s.level === 0 ? deflate_stored(s, flush) : s.strategy === 2 ? deflate_huff(s, flush) : s.strategy === 3 ? deflate_rle(s, flush) : configuration_table[s.level].func(s, flush);
    if (bstate === BS_FINISH_STARTED || bstate === BS_FINISH_DONE) s.status = FINISH_STATE;
    if (bstate === BS_NEED_MORE || bstate === BS_FINISH_STARTED) {
      if (strm.avail_out === 0) s.last_flush = -1;
      return 0;
    }
    if (bstate === BS_BLOCK_DONE) {
      if (flush === 1) _tr_align(s);
      else if (flush !== 5) {
        _tr_stored_block(s, 0, 0, false);
        if (flush === 3) {
          zero(s.head);
          if (s.lookahead === 0) {
            s.strstart = 0;
            s.block_start = 0;
            s.insert = 0;
          }
        }
      }
      flush_pending(strm);
      if (strm.avail_out === 0) {
        s.last_flush = -1;
        return 0;
      }
    }
  }
  if (flush !== 4) return 0;
  if (s.wrap <= 0) return 1;
  if (s.wrap === 2) {
    put_byte(s, strm.adler & 255);
    put_byte(s, strm.adler >> 8 & 255);
    put_byte(s, strm.adler >> 16 & 255);
    put_byte(s, strm.adler >> 24 & 255);
    put_byte(s, strm.total_in & 255);
    put_byte(s, strm.total_in >> 8 & 255);
    put_byte(s, strm.total_in >> 16 & 255);
    put_byte(s, strm.total_in >> 24 & 255);
  } else {
    putShortMSB(s, strm.adler >>> 16);
    putShortMSB(s, strm.adler & 65535);
  }
  flush_pending(strm);
  if (s.wrap > 0) s.wrap = -s.wrap;
  return s.pending !== 0 ? 0 : 1;
};
var deflateEnd = (strm) => {
  if (deflateStateCheck(strm)) return -2;
  const status = strm.state.status;
  strm.state = null;
  return status === BUSY_STATE ? err(strm, -3) : 0;
};
var deflateSetDictionary = (strm, dictionary) => {
  let dictLength = dictionary.length;
  if (deflateStateCheck(strm)) return -2;
  const s = strm.state;
  const wrap = s.wrap;
  if (wrap === 2 || wrap === 1 && s.status !== INIT_STATE || s.lookahead) return -2;
  if (wrap === 1) strm.adler = adler32(strm.adler, dictionary, dictLength, 0);
  s.wrap = 0;
  if (dictLength >= s.w_size) {
    if (wrap === 0) {
      zero(s.head);
      s.strstart = 0;
      s.block_start = 0;
      s.insert = 0;
    }
    let tmpDict = new Uint8Array(s.w_size);
    tmpDict.set(dictionary.subarray(dictLength - s.w_size, dictLength), 0);
    dictionary = tmpDict;
    dictLength = s.w_size;
  }
  const avail = strm.avail_in;
  const next = strm.next_in;
  const input = strm.input;
  strm.avail_in = dictLength;
  strm.next_in = 0;
  strm.input = dictionary;
  fill_window(s);
  while (s.lookahead >= MIN_MATCH) {
    let str = s.strstart;
    let n = s.lookahead - (MIN_MATCH - 1);
    do {
      INSERT_STRING(s, str);
      str++;
    } while (--n);
    s.strstart = str;
    s.lookahead = MIN_MATCH - 1;
    fill_window(s);
  }
  s.strstart += s.lookahead;
  s.block_start = s.strstart;
  s.insert = s.lookahead;
  s.lookahead = 0;
  s.match_length = s.prev_length = MIN_MATCH - 1;
  s.match_available = 0;
  strm.next_in = next;
  strm.input = input;
  strm.avail_in = avail;
  s.wrap = wrap;
  return 0;
};
var BAD$1 = 16209;
var TYPE$1 = 16191;
function inflate_fast(strm, start) {
  let _in;
  let last;
  let _out;
  let beg;
  let end;
  let dmax;
  let wsize;
  let whave;
  let wnext;
  let s_window;
  let hold;
  let bits;
  let lcode;
  let dcode;
  let lmask;
  let dmask;
  let here;
  let op;
  let len;
  let dist;
  let from;
  let from_source;
  let input, output;
  const state = strm.state;
  _in = strm.next_in;
  input = strm.input;
  last = _in + (strm.avail_in - 5);
  _out = strm.next_out;
  output = strm.output;
  beg = _out - (start - strm.avail_out);
  end = _out + (strm.avail_out - 257);
  dmax = state.dmax;
  wsize = state.wsize;
  whave = state.whave;
  wnext = state.wnext;
  s_window = state.window;
  hold = state.hold;
  bits = state.bits;
  lcode = state.lencode;
  dcode = state.distcode;
  lmask = (1 << state.lenbits) - 1;
  dmask = (1 << state.distbits) - 1;
  top: do {
    if (bits < 15) {
      hold += input[_in++] << bits;
      bits += 8;
      hold += input[_in++] << bits;
      bits += 8;
    }
    here = lcode[hold & lmask];
    dolen: for (; ; ) {
      op = here >>> 24;
      hold >>>= op;
      bits -= op;
      op = here >>> 16 & 255;
      if (op === 0) output[_out++] = here & 65535;
      else if (op & 16) {
        len = here & 65535;
        op &= 15;
        if (op) {
          if (bits < op) {
            hold += input[_in++] << bits;
            bits += 8;
          }
          len += hold & (1 << op) - 1;
          hold >>>= op;
          bits -= op;
        }
        if (bits < 15) {
          hold += input[_in++] << bits;
          bits += 8;
          hold += input[_in++] << bits;
          bits += 8;
        }
        here = dcode[hold & dmask];
        dodist: for (; ; ) {
          op = here >>> 24;
          hold >>>= op;
          bits -= op;
          op = here >>> 16 & 255;
          if (op & 16) {
            dist = here & 65535;
            op &= 15;
            if (bits < op) {
              hold += input[_in++] << bits;
              bits += 8;
              if (bits < op) {
                hold += input[_in++] << bits;
                bits += 8;
              }
            }
            dist += hold & (1 << op) - 1;
            if (dist > dmax) {
              strm.msg = "invalid distance too far back";
              state.mode = BAD$1;
              break top;
            }
            hold >>>= op;
            bits -= op;
            op = _out - beg;
            if (dist > op) {
              op = dist - op;
              if (op > whave) {
                if (state.sane) {
                  strm.msg = "invalid distance too far back";
                  state.mode = BAD$1;
                  break top;
                }
              }
              from = 0;
              from_source = s_window;
              if (wnext === 0) {
                from += wsize - op;
                if (op < len) {
                  len -= op;
                  do
                    output[_out++] = s_window[from++];
                  while (--op);
                  from = _out - dist;
                  from_source = output;
                }
              } else if (wnext < op) {
                from += wsize + wnext - op;
                op -= wnext;
                if (op < len) {
                  len -= op;
                  do
                    output[_out++] = s_window[from++];
                  while (--op);
                  from = 0;
                  if (wnext < len) {
                    op = wnext;
                    len -= op;
                    do
                      output[_out++] = s_window[from++];
                    while (--op);
                    from = _out - dist;
                    from_source = output;
                  }
                }
              } else {
                from += wnext - op;
                if (op < len) {
                  len -= op;
                  do
                    output[_out++] = s_window[from++];
                  while (--op);
                  from = _out - dist;
                  from_source = output;
                }
              }
              while (len > 2) {
                output[_out++] = from_source[from++];
                output[_out++] = from_source[from++];
                output[_out++] = from_source[from++];
                len -= 3;
              }
              if (len) {
                output[_out++] = from_source[from++];
                if (len > 1) output[_out++] = from_source[from++];
              }
            } else {
              from = _out - dist;
              do {
                output[_out++] = output[from++];
                output[_out++] = output[from++];
                output[_out++] = output[from++];
                len -= 3;
              } while (len > 2);
              if (len) {
                output[_out++] = output[from++];
                if (len > 1) output[_out++] = output[from++];
              }
            }
          } else if ((op & 64) === 0) {
            here = dcode[(here & 65535) + (hold & (1 << op) - 1)];
            continue dodist;
          } else {
            strm.msg = "invalid distance code";
            state.mode = BAD$1;
            break top;
          }
          break;
        }
      } else if ((op & 64) === 0) {
        here = lcode[(here & 65535) + (hold & (1 << op) - 1)];
        continue dolen;
      } else if (op & 32) {
        state.mode = TYPE$1;
        break top;
      } else {
        strm.msg = "invalid literal/length code";
        state.mode = BAD$1;
        break top;
      }
      break;
    }
  } while (_in < last && _out < end);
  len = bits >> 3;
  _in -= len;
  bits -= len << 3;
  hold &= (1 << bits) - 1;
  strm.next_in = _in;
  strm.next_out = _out;
  strm.avail_in = _in < last ? 5 + (last - _in) : 5 - (_in - last);
  strm.avail_out = _out < end ? 257 + (end - _out) : 257 - (_out - end);
  state.hold = hold;
  state.bits = bits;
}
var MAXBITS = 15;
var ENOUGH_LENS$1 = 852;
var ENOUGH_DISTS$1 = 592;
var CODES$1 = 0;
var LENS$1 = 1;
var DISTS$1 = 2;
var lbase = new Uint16Array([
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  13,
  15,
  17,
  19,
  23,
  27,
  31,
  35,
  43,
  51,
  59,
  67,
  83,
  99,
  115,
  131,
  163,
  195,
  227,
  258,
  0,
  0
]);
var lext = new Uint8Array([
  16,
  16,
  16,
  16,
  16,
  16,
  16,
  16,
  17,
  17,
  17,
  17,
  18,
  18,
  18,
  18,
  19,
  19,
  19,
  19,
  20,
  20,
  20,
  20,
  21,
  21,
  21,
  21,
  16,
  199,
  75
]);
var dbase = new Uint16Array([
  1,
  2,
  3,
  4,
  5,
  7,
  9,
  13,
  17,
  25,
  33,
  49,
  65,
  97,
  129,
  193,
  257,
  385,
  513,
  769,
  1025,
  1537,
  2049,
  3073,
  4097,
  6145,
  8193,
  12289,
  16385,
  24577,
  0,
  0
]);
var dext = new Uint8Array([
  16,
  16,
  16,
  16,
  17,
  17,
  18,
  18,
  19,
  19,
  20,
  20,
  21,
  21,
  22,
  22,
  23,
  23,
  24,
  24,
  25,
  25,
  26,
  26,
  27,
  27,
  28,
  28,
  29,
  29,
  64,
  64
]);
var inflate_table = (type, lens, lens_index, codes, table, table_index, work, opts) => {
  const bits = opts.bits;
  let len = 0;
  let sym = 0;
  let min = 0, max = 0;
  let root = 0;
  let curr = 0;
  let drop = 0;
  let left = 0;
  let used = 0;
  let huff = 0;
  let incr;
  let fill;
  let low;
  let mask;
  let next;
  let base = null;
  let match2;
  const count = /* @__PURE__ */ new Uint16Array(16);
  const offs = /* @__PURE__ */ new Uint16Array(16);
  let extra = null;
  let here_bits, here_op, here_val;
  for (len = 0; len <= MAXBITS; len++) count[len] = 0;
  for (sym = 0; sym < codes; sym++) count[lens[lens_index + sym]]++;
  root = bits;
  for (max = MAXBITS; max >= 1; max--) if (count[max] !== 0) break;
  if (root > max) root = max;
  if (max === 0) {
    table[table_index++] = 20971520;
    table[table_index++] = 20971520;
    opts.bits = 1;
    return 0;
  }
  for (min = 1; min < max; min++) if (count[min] !== 0) break;
  if (root < min) root = min;
  left = 1;
  for (len = 1; len <= MAXBITS; len++) {
    left <<= 1;
    left -= count[len];
    if (left < 0) return -1;
  }
  if (left > 0 && (type === CODES$1 || max !== 1)) return -1;
  offs[1] = 0;
  for (len = 1; len < MAXBITS; len++) offs[len + 1] = offs[len] + count[len];
  for (sym = 0; sym < codes; sym++) if (lens[lens_index + sym] !== 0) work[offs[lens[lens_index + sym]]++] = sym;
  if (type === CODES$1) {
    base = extra = work;
    match2 = 20;
  } else if (type === LENS$1) {
    base = lbase;
    extra = lext;
    match2 = 257;
  } else {
    base = dbase;
    extra = dext;
    match2 = 0;
  }
  huff = 0;
  sym = 0;
  len = min;
  next = table_index;
  curr = root;
  drop = 0;
  low = -1;
  used = 1 << root;
  mask = used - 1;
  if (type === LENS$1 && used > ENOUGH_LENS$1 || type === DISTS$1 && used > ENOUGH_DISTS$1) return 1;
  for (; ; ) {
    here_bits = len - drop;
    if (work[sym] + 1 < match2) {
      here_op = 0;
      here_val = work[sym];
    } else if (work[sym] >= match2) {
      here_op = extra[work[sym] - match2];
      here_val = base[work[sym] - match2];
    } else {
      here_op = 96;
      here_val = 0;
    }
    incr = 1 << len - drop;
    fill = 1 << curr;
    min = fill;
    do {
      fill -= incr;
      table[next + (huff >> drop) + fill] = here_bits << 24 | here_op << 16 | here_val | 0;
    } while (fill !== 0);
    incr = 1 << len - 1;
    while (huff & incr) incr >>= 1;
    if (incr !== 0) {
      huff &= incr - 1;
      huff += incr;
    } else huff = 0;
    sym++;
    if (--count[len] === 0) {
      if (len === max) break;
      len = lens[lens_index + work[sym]];
    }
    if (len > root && (huff & mask) !== low) {
      if (drop === 0) drop = root;
      next += min;
      curr = len - drop;
      left = 1 << curr;
      while (curr + drop < max) {
        left -= count[curr + drop];
        if (left <= 0) break;
        curr++;
        left <<= 1;
      }
      used += 1 << curr;
      if (type === LENS$1 && used > ENOUGH_LENS$1 || type === DISTS$1 && used > ENOUGH_DISTS$1) return 1;
      low = huff & mask;
      table[low] = root << 24 | curr << 16 | next - table_index | 0;
    }
  }
  if (huff !== 0) table[next + huff] = len - drop << 24 | 4194304;
  opts.bits = root;
  return 0;
};
var CODES = 0;
var LENS = 1;
var DISTS = 2;
var HEAD = 16180;
var FLAGS = 16181;
var TIME = 16182;
var OS = 16183;
var EXLEN = 16184;
var EXTRA = 16185;
var NAME = 16186;
var COMMENT = 16187;
var HCRC = 16188;
var DICTID = 16189;
var DICT = 16190;
var TYPE = 16191;
var TYPEDO = 16192;
var STORED = 16193;
var COPY_ = 16194;
var COPY = 16195;
var TABLE = 16196;
var LENLENS = 16197;
var CODELENS = 16198;
var LEN_ = 16199;
var LEN = 16200;
var LENEXT = 16201;
var DIST = 16202;
var DISTEXT = 16203;
var MATCH = 16204;
var LIT = 16205;
var CHECK = 16206;
var LENGTH = 16207;
var DONE = 16208;
var BAD = 16209;
var MEM = 16210;
var SYNC = 16211;
var ENOUGH_LENS = 852;
var ENOUGH_DISTS = 592;
var zswap32 = (q) => {
  return (q >>> 24 & 255) + (q >>> 8 & 65280) + ((q & 65280) << 8) + ((q & 255) << 24);
};
var InflateState = class {
  constructor() {
    this.strm = null;
    this.mode = 0;
    this.last = false;
    this.wrap = 0;
    this.havedict = false;
    this.flags = 0;
    this.dmax = 0;
    this.check = 0;
    this.total = 0;
    this.head = null;
    this.wbits = 0;
    this.wsize = 0;
    this.whave = 0;
    this.wnext = 0;
    this.window = null;
    this.hold = 0;
    this.bits = 0;
    this.length = 0;
    this.offset = 0;
    this.extra = 0;
    this.lencode = null;
    this.distcode = null;
    this.lenbits = 0;
    this.distbits = 0;
    this.ncode = 0;
    this.nlen = 0;
    this.ndist = 0;
    this.have = 0;
    this.next = null;
    this.lens = /* @__PURE__ */ new Uint16Array(320);
    this.work = /* @__PURE__ */ new Uint16Array(288);
    this.lendyn = null;
    this.distdyn = null;
    this.sane = 0;
    this.back = 0;
    this.was = 0;
  }
};
var inflateStateCheck = (strm) => {
  if (!strm) return 1;
  const state = strm.state;
  if (!state || state.strm !== strm || state.mode < HEAD || state.mode > SYNC) return 1;
  return 0;
};
var inflateResetKeep = (strm) => {
  if (inflateStateCheck(strm)) return -2;
  const state = strm.state;
  strm.total_in = strm.total_out = state.total = 0;
  strm.msg = "";
  if (state.wrap) strm.adler = state.wrap & 1;
  state.mode = HEAD;
  state.last = 0;
  state.havedict = 0;
  state.flags = -1;
  state.dmax = 32768;
  state.head = null;
  state.hold = 0;
  state.bits = 0;
  state.lencode = state.lendyn = new Int32Array(ENOUGH_LENS);
  state.distcode = state.distdyn = new Int32Array(ENOUGH_DISTS);
  state.sane = 1;
  state.back = -1;
  return 0;
};
var inflateReset = (strm) => {
  if (inflateStateCheck(strm)) return -2;
  const state = strm.state;
  state.wsize = 0;
  state.whave = 0;
  state.wnext = 0;
  return inflateResetKeep(strm);
};
var inflateReset2 = (strm, windowBits) => {
  let wrap;
  if (inflateStateCheck(strm)) return -2;
  const state = strm.state;
  if (windowBits < 0) {
    wrap = 0;
    windowBits = -windowBits;
  } else {
    wrap = (windowBits >> 4) + 5;
    if (windowBits < 48) windowBits &= 15;
  }
  if (windowBits && (windowBits < 8 || windowBits > 15)) return -2;
  if (state.window !== null && state.wbits !== windowBits) state.window = null;
  state.wrap = wrap;
  state.wbits = windowBits;
  return inflateReset(strm);
};
var inflateInit2 = (strm, windowBits) => {
  if (!strm) return -2;
  const state = new InflateState();
  strm.state = state;
  state.strm = strm;
  state.window = null;
  state.mode = HEAD;
  const ret = inflateReset2(strm, windowBits);
  if (ret !== 0) strm.state = null;
  return ret;
};
var virgin = true;
var lenfix;
var distfix;
var fixedtables = (state) => {
  if (virgin) {
    lenfix = /* @__PURE__ */ new Int32Array(512);
    distfix = /* @__PURE__ */ new Int32Array(32);
    let sym = 0;
    while (sym < 144) state.lens[sym++] = 8;
    while (sym < 256) state.lens[sym++] = 9;
    while (sym < 280) state.lens[sym++] = 7;
    while (sym < 288) state.lens[sym++] = 8;
    inflate_table(LENS, state.lens, 0, 288, lenfix, 0, state.work, { bits: 9 });
    sym = 0;
    while (sym < 32) state.lens[sym++] = 5;
    inflate_table(DISTS, state.lens, 0, 32, distfix, 0, state.work, { bits: 5 });
    virgin = false;
  }
  state.lencode = lenfix;
  state.lenbits = 9;
  state.distcode = distfix;
  state.distbits = 5;
};
var updatewindow = (strm, src, end, copy) => {
  let dist;
  const state = strm.state;
  if (state.window === null) state.window = new Uint8Array(1 << state.wbits);
  if (state.wsize === 0) {
    state.wsize = 1 << state.wbits;
    state.wnext = 0;
    state.whave = 0;
  }
  if (copy >= state.wsize) {
    state.window.set(src.subarray(end - state.wsize, end), 0);
    state.wnext = 0;
    state.whave = state.wsize;
  } else {
    dist = state.wsize - state.wnext;
    if (dist > copy) dist = copy;
    state.window.set(src.subarray(end - copy, end - copy + dist), state.wnext);
    copy -= dist;
    if (copy) {
      state.window.set(src.subarray(end - copy, end), 0);
      state.wnext = copy;
      state.whave = state.wsize;
    } else {
      state.wnext += dist;
      if (state.wnext === state.wsize) state.wnext = 0;
      if (state.whave < state.wsize) state.whave += dist;
    }
  }
  return 0;
};
var inflate$1 = (strm, flush) => {
  let state;
  let input, output;
  let next;
  let put;
  let have, left;
  let hold;
  let bits;
  let _in, _out;
  let copy;
  let from;
  let from_source;
  let here = 0;
  let here_bits, here_op, here_val;
  let last_bits, last_op, last_val;
  let len;
  let ret;
  const hbuf = /* @__PURE__ */ new Uint8Array(4);
  let opts;
  let n;
  const order2 = new Uint8Array([
    16,
    17,
    18,
    0,
    8,
    7,
    9,
    6,
    10,
    5,
    11,
    4,
    12,
    3,
    13,
    2,
    14,
    1,
    15
  ]);
  if (inflateStateCheck(strm) || !strm.output || !strm.input && strm.avail_in !== 0) return -2;
  state = strm.state;
  if (state.mode === TYPE) state.mode = TYPEDO;
  put = strm.next_out;
  output = strm.output;
  left = strm.avail_out;
  next = strm.next_in;
  input = strm.input;
  have = strm.avail_in;
  hold = state.hold;
  bits = state.bits;
  _in = have;
  _out = left;
  ret = 0;
  inf_leave: for (; ; ) switch (state.mode) {
    case HEAD:
      if (state.wrap === 0) {
        state.mode = TYPEDO;
        break;
      }
      while (bits < 16) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if (state.wrap & 2 && hold === 35615) {
        if (state.wbits === 0) state.wbits = 15;
        state.check = 0;
        hbuf[0] = hold & 255;
        hbuf[1] = hold >>> 8 & 255;
        state.check = crc32(state.check, hbuf, 2, 0);
        hold = 0;
        bits = 0;
        state.mode = FLAGS;
        break;
      }
      if (state.head) state.head.done = false;
      if (!(state.wrap & 1) || (((hold & 255) << 8) + (hold >> 8)) % 31) {
        strm.msg = "incorrect header check";
        state.mode = BAD;
        break;
      }
      if ((hold & 15) !== 8) {
        strm.msg = "unknown compression method";
        state.mode = BAD;
        break;
      }
      hold >>>= 4;
      bits -= 4;
      len = (hold & 15) + 8;
      if (state.wbits === 0) state.wbits = len;
      if (len > 15 || len > state.wbits) {
        strm.msg = "invalid window size";
        state.mode = BAD;
        break;
      }
      state.dmax = 1 << state.wbits;
      state.flags = 0;
      strm.adler = state.check = 1;
      state.mode = hold & 512 ? DICTID : TYPE;
      hold = 0;
      bits = 0;
      break;
    case FLAGS:
      while (bits < 16) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      state.flags = hold;
      if ((state.flags & 255) !== 8) {
        strm.msg = "unknown compression method";
        state.mode = BAD;
        break;
      }
      if (state.flags & 57344) {
        strm.msg = "unknown header flags set";
        state.mode = BAD;
        break;
      }
      if (state.head) state.head.text = hold >> 8 & 1;
      if (state.flags & 512 && state.wrap & 4) {
        hbuf[0] = hold & 255;
        hbuf[1] = hold >>> 8 & 255;
        state.check = crc32(state.check, hbuf, 2, 0);
      }
      hold = 0;
      bits = 0;
      state.mode = TIME;
    case TIME:
      while (bits < 32) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if (state.head) state.head.time = hold >>> 0;
      if (state.flags & 512 && state.wrap & 4) {
        hbuf[0] = hold & 255;
        hbuf[1] = hold >>> 8 & 255;
        hbuf[2] = hold >>> 16 & 255;
        hbuf[3] = hold >>> 24 & 255;
        state.check = crc32(state.check, hbuf, 4, 0);
      }
      hold = 0;
      bits = 0;
      state.mode = OS;
    case OS:
      while (bits < 16) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if (state.head) {
        state.head.xflags = hold & 255;
        state.head.os = hold >> 8;
      }
      if (state.flags & 512 && state.wrap & 4) {
        hbuf[0] = hold & 255;
        hbuf[1] = hold >>> 8 & 255;
        state.check = crc32(state.check, hbuf, 2, 0);
      }
      hold = 0;
      bits = 0;
      state.mode = EXLEN;
    case EXLEN:
      if (state.flags & 1024) {
        while (bits < 16) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        state.length = hold;
        if (state.head) state.head.extra_len = hold;
        if (state.flags & 512 && state.wrap & 4) {
          hbuf[0] = hold & 255;
          hbuf[1] = hold >>> 8 & 255;
          state.check = crc32(state.check, hbuf, 2, 0);
        }
        hold = 0;
        bits = 0;
      } else if (state.head) state.head.extra = null;
      state.mode = EXTRA;
    case EXTRA:
      if (state.flags & 1024) {
        copy = state.length;
        if (copy > have) copy = have;
        if (copy) {
          if (state.head) {
            len = state.head.extra_len - state.length;
            if (!state.head.extra) state.head.extra = new Uint8Array(state.head.extra_len);
            state.head.extra.set(input.subarray(next, next + copy), len);
          }
          if (state.flags & 512 && state.wrap & 4) state.check = crc32(state.check, input, copy, next);
          have -= copy;
          next += copy;
          state.length -= copy;
        }
        if (state.length) break inf_leave;
      }
      state.length = 0;
      state.mode = NAME;
    case NAME:
      if (state.flags & 2048) {
        if (have === 0) break inf_leave;
        copy = 0;
        do {
          len = input[next + copy++];
          if (state.head && len && state.length < 65536) {
            state.head.name += String.fromCharCode(len);
            state.length++;
          }
        } while (len && copy < have);
        if (state.flags & 512 && state.wrap & 4) state.check = crc32(state.check, input, copy, next);
        have -= copy;
        next += copy;
        if (len) break inf_leave;
      } else if (state.head) state.head.name = null;
      state.length = 0;
      state.mode = COMMENT;
    case COMMENT:
      if (state.flags & 4096) {
        if (have === 0) break inf_leave;
        copy = 0;
        do {
          len = input[next + copy++];
          if (state.head && len && state.length < 65536) {
            state.head.comment += String.fromCharCode(len);
            state.length++;
          }
        } while (len && copy < have);
        if (state.flags & 512 && state.wrap & 4) state.check = crc32(state.check, input, copy, next);
        have -= copy;
        next += copy;
        if (len) break inf_leave;
      } else if (state.head) state.head.comment = null;
      state.mode = HCRC;
    case HCRC:
      if (state.flags & 512) {
        while (bits < 16) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        if (state.wrap & 4 && hold !== (state.check & 65535)) {
          strm.msg = "header crc mismatch";
          state.mode = BAD;
          break;
        }
        hold = 0;
        bits = 0;
      }
      if (state.head) {
        state.head.hcrc = state.flags >> 9 & 1;
        state.head.done = true;
      }
      strm.adler = state.check = 0;
      state.mode = TYPE;
      break;
    case DICTID:
      while (bits < 32) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      strm.adler = state.check = zswap32(hold);
      hold = 0;
      bits = 0;
      state.mode = DICT;
    case DICT:
      if (state.havedict === 0) {
        strm.next_out = put;
        strm.avail_out = left;
        strm.next_in = next;
        strm.avail_in = have;
        state.hold = hold;
        state.bits = bits;
        return 2;
      }
      strm.adler = state.check = 1;
      state.mode = TYPE;
    case TYPE:
      if (flush === 5 || flush === 6) break inf_leave;
    case TYPEDO:
      if (state.last) {
        hold >>>= bits & 7;
        bits -= bits & 7;
        state.mode = CHECK;
        break;
      }
      while (bits < 3) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      state.last = hold & 1;
      hold >>>= 1;
      bits -= 1;
      switch (hold & 3) {
        case 0:
          state.mode = STORED;
          break;
        case 1:
          fixedtables(state);
          state.mode = LEN_;
          if (flush === 6) {
            hold >>>= 2;
            bits -= 2;
            break inf_leave;
          }
          break;
        case 2:
          state.mode = TABLE;
          break;
        case 3:
          strm.msg = "invalid block type";
          state.mode = BAD;
      }
      hold >>>= 2;
      bits -= 2;
      break;
    case STORED:
      hold >>>= bits & 7;
      bits -= bits & 7;
      while (bits < 32) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if ((hold & 65535) !== (hold >>> 16 ^ 65535)) {
        strm.msg = "invalid stored block lengths";
        state.mode = BAD;
        break;
      }
      state.length = hold & 65535;
      hold = 0;
      bits = 0;
      state.mode = COPY_;
      if (flush === 6) break inf_leave;
    case COPY_:
      state.mode = COPY;
    case COPY:
      copy = state.length;
      if (copy) {
        if (copy > have) copy = have;
        if (copy > left) copy = left;
        if (copy === 0) break inf_leave;
        output.set(input.subarray(next, next + copy), put);
        have -= copy;
        next += copy;
        left -= copy;
        put += copy;
        state.length -= copy;
        break;
      }
      state.mode = TYPE;
      break;
    case TABLE:
      while (bits < 14) {
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      state.nlen = (hold & 31) + 257;
      hold >>>= 5;
      bits -= 5;
      state.ndist = (hold & 31) + 1;
      hold >>>= 5;
      bits -= 5;
      state.ncode = (hold & 15) + 4;
      hold >>>= 4;
      bits -= 4;
      if (state.nlen > 286 || state.ndist > 30) {
        strm.msg = "too many length or distance symbols";
        state.mode = BAD;
        break;
      }
      state.have = 0;
      state.mode = LENLENS;
    case LENLENS:
      while (state.have < state.ncode) {
        while (bits < 3) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        state.lens[order2[state.have++]] = hold & 7;
        hold >>>= 3;
        bits -= 3;
      }
      while (state.have < 19) state.lens[order2[state.have++]] = 0;
      state.lencode = state.lendyn;
      state.lenbits = 7;
      opts = { bits: state.lenbits };
      ret = inflate_table(CODES, state.lens, 0, 19, state.lencode, 0, state.work, opts);
      state.lenbits = opts.bits;
      if (ret) {
        strm.msg = "invalid code lengths set";
        state.mode = BAD;
        break;
      }
      state.have = 0;
      state.mode = CODELENS;
    case CODELENS:
      while (state.have < state.nlen + state.ndist) {
        for (; ; ) {
          here = state.lencode[hold & (1 << state.lenbits) - 1];
          here_bits = here >>> 24;
          here_op = here >>> 16 & 255;
          here_val = here & 65535;
          if (here_bits <= bits) break;
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        if (here_val < 16) {
          hold >>>= here_bits;
          bits -= here_bits;
          state.lens[state.have++] = here_val;
        } else {
          if (here_val === 16) {
            n = here_bits + 2;
            while (bits < n) {
              if (have === 0) break inf_leave;
              have--;
              hold += input[next++] << bits;
              bits += 8;
            }
            hold >>>= here_bits;
            bits -= here_bits;
            if (state.have === 0) {
              strm.msg = "invalid bit length repeat";
              state.mode = BAD;
              break;
            }
            len = state.lens[state.have - 1];
            copy = 3 + (hold & 3);
            hold >>>= 2;
            bits -= 2;
          } else if (here_val === 17) {
            n = here_bits + 3;
            while (bits < n) {
              if (have === 0) break inf_leave;
              have--;
              hold += input[next++] << bits;
              bits += 8;
            }
            hold >>>= here_bits;
            bits -= here_bits;
            len = 0;
            copy = 3 + (hold & 7);
            hold >>>= 3;
            bits -= 3;
          } else {
            n = here_bits + 7;
            while (bits < n) {
              if (have === 0) break inf_leave;
              have--;
              hold += input[next++] << bits;
              bits += 8;
            }
            hold >>>= here_bits;
            bits -= here_bits;
            len = 0;
            copy = 11 + (hold & 127);
            hold >>>= 7;
            bits -= 7;
          }
          if (state.have + copy > state.nlen + state.ndist) {
            strm.msg = "invalid bit length repeat";
            state.mode = BAD;
            break;
          }
          while (copy--) state.lens[state.have++] = len;
        }
      }
      if (state.mode === BAD) break;
      if (state.lens[256] === 0) {
        strm.msg = "invalid code -- missing end-of-block";
        state.mode = BAD;
        break;
      }
      state.lenbits = 9;
      opts = { bits: state.lenbits };
      ret = inflate_table(LENS, state.lens, 0, state.nlen, state.lencode, 0, state.work, opts);
      state.lenbits = opts.bits;
      if (ret) {
        strm.msg = "invalid literal/lengths set";
        state.mode = BAD;
        break;
      }
      state.distbits = 6;
      state.distcode = state.distdyn;
      opts = { bits: state.distbits };
      ret = inflate_table(DISTS, state.lens, state.nlen, state.ndist, state.distcode, 0, state.work, opts);
      state.distbits = opts.bits;
      if (ret) {
        strm.msg = "invalid distances set";
        state.mode = BAD;
        break;
      }
      state.mode = LEN_;
      if (flush === 6) break inf_leave;
    case LEN_:
      state.mode = LEN;
    case LEN:
      if (have >= 6 && left >= 258) {
        strm.next_out = put;
        strm.avail_out = left;
        strm.next_in = next;
        strm.avail_in = have;
        state.hold = hold;
        state.bits = bits;
        inflate_fast(strm, _out);
        put = strm.next_out;
        output = strm.output;
        left = strm.avail_out;
        next = strm.next_in;
        input = strm.input;
        have = strm.avail_in;
        hold = state.hold;
        bits = state.bits;
        if (state.mode === TYPE) state.back = -1;
        break;
      }
      state.back = 0;
      for (; ; ) {
        here = state.lencode[hold & (1 << state.lenbits) - 1];
        here_bits = here >>> 24;
        here_op = here >>> 16 & 255;
        here_val = here & 65535;
        if (here_bits <= bits) break;
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if (here_op && (here_op & 240) === 0) {
        last_bits = here_bits;
        last_op = here_op;
        last_val = here_val;
        for (; ; ) {
          here = state.lencode[last_val + ((hold & (1 << last_bits + last_op) - 1) >> last_bits)];
          here_bits = here >>> 24;
          here_op = here >>> 16 & 255;
          here_val = here & 65535;
          if (last_bits + here_bits <= bits) break;
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        hold >>>= last_bits;
        bits -= last_bits;
        state.back += last_bits;
      }
      hold >>>= here_bits;
      bits -= here_bits;
      state.back += here_bits;
      state.length = here_val;
      if (here_op === 0) {
        state.mode = LIT;
        break;
      }
      if (here_op & 32) {
        state.back = -1;
        state.mode = TYPE;
        break;
      }
      if (here_op & 64) {
        strm.msg = "invalid literal/length code";
        state.mode = BAD;
        break;
      }
      state.extra = here_op & 15;
      state.mode = LENEXT;
    case LENEXT:
      if (state.extra) {
        n = state.extra;
        while (bits < n) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        state.length += hold & (1 << state.extra) - 1;
        hold >>>= state.extra;
        bits -= state.extra;
        state.back += state.extra;
      }
      state.was = state.length;
      state.mode = DIST;
    case DIST:
      for (; ; ) {
        here = state.distcode[hold & (1 << state.distbits) - 1];
        here_bits = here >>> 24;
        here_op = here >>> 16 & 255;
        here_val = here & 65535;
        if (here_bits <= bits) break;
        if (have === 0) break inf_leave;
        have--;
        hold += input[next++] << bits;
        bits += 8;
      }
      if ((here_op & 240) === 0) {
        last_bits = here_bits;
        last_op = here_op;
        last_val = here_val;
        for (; ; ) {
          here = state.distcode[last_val + ((hold & (1 << last_bits + last_op) - 1) >> last_bits)];
          here_bits = here >>> 24;
          here_op = here >>> 16 & 255;
          here_val = here & 65535;
          if (last_bits + here_bits <= bits) break;
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        hold >>>= last_bits;
        bits -= last_bits;
        state.back += last_bits;
      }
      hold >>>= here_bits;
      bits -= here_bits;
      state.back += here_bits;
      if (here_op & 64) {
        strm.msg = "invalid distance code";
        state.mode = BAD;
        break;
      }
      state.offset = here_val;
      state.extra = here_op & 15;
      state.mode = DISTEXT;
    case DISTEXT:
      if (state.extra) {
        n = state.extra;
        while (bits < n) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        state.offset += hold & (1 << state.extra) - 1;
        hold >>>= state.extra;
        bits -= state.extra;
        state.back += state.extra;
      }
      if (state.offset > state.dmax) {
        strm.msg = "invalid distance too far back";
        state.mode = BAD;
        break;
      }
      state.mode = MATCH;
    case MATCH:
      if (left === 0) break inf_leave;
      copy = _out - left;
      if (state.offset > copy) {
        copy = state.offset - copy;
        if (copy > state.whave) {
          if (state.sane) {
            strm.msg = "invalid distance too far back";
            state.mode = BAD;
            break;
          }
        }
        if (copy > state.wnext) {
          copy -= state.wnext;
          from = state.wsize - copy;
        } else from = state.wnext - copy;
        if (copy > state.length) copy = state.length;
        from_source = state.window;
      } else {
        from_source = output;
        from = put - state.offset;
        copy = state.length;
      }
      if (copy > left) copy = left;
      left -= copy;
      state.length -= copy;
      do
        output[put++] = from_source[from++];
      while (--copy);
      if (state.length === 0) state.mode = LEN;
      break;
    case LIT:
      if (left === 0) break inf_leave;
      output[put++] = state.length;
      left--;
      state.mode = LEN;
      break;
    case CHECK:
      if (state.wrap) {
        while (bits < 32) {
          if (have === 0) break inf_leave;
          have--;
          hold |= input[next++] << bits;
          bits += 8;
        }
        _out -= left;
        strm.total_out += _out;
        state.total += _out;
        if (state.wrap & 4 && _out) strm.adler = state.check = state.flags ? crc32(state.check, output, _out, put - _out) : adler32(state.check, output, _out, put - _out);
        _out = left;
        if (state.wrap & 4 && (state.flags ? hold : zswap32(hold)) !== state.check) {
          strm.msg = "incorrect data check";
          state.mode = BAD;
          break;
        }
        hold = 0;
        bits = 0;
      }
      state.mode = LENGTH;
    case LENGTH:
      if (state.wrap && state.flags) {
        while (bits < 32) {
          if (have === 0) break inf_leave;
          have--;
          hold += input[next++] << bits;
          bits += 8;
        }
        if (state.wrap & 4 && hold !== (state.total & 4294967295)) {
          strm.msg = "incorrect length check";
          state.mode = BAD;
          break;
        }
        hold = 0;
        bits = 0;
      }
      state.mode = DONE;
    case DONE:
      ret = 1;
      break inf_leave;
    case BAD:
      ret = -3;
      break inf_leave;
    case MEM:
      return -4;
    case SYNC:
    default:
      return -2;
  }
  strm.next_out = put;
  strm.avail_out = left;
  strm.next_in = next;
  strm.avail_in = have;
  state.hold = hold;
  state.bits = bits;
  if (state.wsize || _out !== strm.avail_out && state.mode < BAD && (state.mode < CHECK || flush !== 4)) {
    if (updatewindow(strm, strm.output, strm.next_out, _out - strm.avail_out)) {
      state.mode = MEM;
      return -4;
    }
  }
  _in -= strm.avail_in;
  _out -= strm.avail_out;
  strm.total_in += _in;
  strm.total_out += _out;
  state.total += _out;
  if (state.wrap & 4 && _out) strm.adler = state.check = state.flags ? crc32(state.check, output, _out, strm.next_out - _out) : adler32(state.check, output, _out, strm.next_out - _out);
  strm.data_type = state.bits + (state.last ? 64 : 0) + (state.mode === TYPE ? 128 : 0) + (state.mode === LEN_ || state.mode === COPY_ ? 256 : 0);
  if ((_in === 0 && _out === 0 || flush === 4) && ret === 0) ret = -5;
  return ret;
};
var inflateEnd = (strm) => {
  if (inflateStateCheck(strm)) return -2;
  let state = strm.state;
  if (state.window) state.window = null;
  strm.state = null;
  return 0;
};
var inflateSetDictionary = (strm, dictionary) => {
  const dictLength = dictionary.length;
  let state;
  let dictid;
  let ret;
  if (inflateStateCheck(strm)) return -2;
  state = strm.state;
  if (state.wrap !== 0 && state.mode !== DICT) return -2;
  if (state.mode === DICT) {
    dictid = 1;
    dictid = adler32(dictid, dictionary, dictLength, 0);
    if (dictid !== state.check) return -3;
  }
  ret = updatewindow(strm, dictionary, dictLength, dictLength);
  if (ret) {
    state.mode = MEM;
    return -4;
  }
  state.havedict = 1;
  return 0;
};
var ZStream = class {
  constructor() {
    this.input = null;
    this.next_in = 0;
    this.avail_in = 0;
    this.total_in = 0;
    this.output = null;
    this.next_out = 0;
    this.avail_out = 0;
    this.total_out = 0;
    this.msg = "";
    this.state = null;
    this.data_type = 2;
    this.adler = 0;
  }
};
var flattenChunks = (chunks) => {
  const result = new Uint8Array(chunks.reduce((len, chunk) => len + chunk.length, 0));
  let pos = 0;
  for (const chunk of chunks) {
    result.set(chunk, pos);
    pos += chunk.length;
  }
  return result;
};
var toString$1 = Object.prototype.toString;
var defaultOptions$1 = {
  level: -1,
  chunkSize: 16384,
  windowBits: 15,
  memLevel: 8,
  strategy: 0,
  raw: false,
  gzip: false,
  legacyHash: false,
  dictionary: /* @__PURE__ */ new Uint8Array(0)
};
var Deflate = class {
  options;
  /**
  * Error code after deflate finishes. {@link Z_OK} on success.
  * You will not need it in real life, because deflate errors
  * are possible only on wrong options or bad custom `onData` / `onEnd`
  * handlers.
  */
  err;
  /** Error message, if {@link Deflate.err} is not {@link Z_OK}. */
  msg;
  ended;
  started;
  /**
  * Chunks of output data, if {@link Deflate.onData} not overridden.
  * @internal
  */
  chunks;
  strm;
  /**
  * Compressed result, generated by default {@link Deflate.onData}
  * and {@link Deflate.onEnd} handlers. Filled after you push last chunk
  * (call {@link Deflate.push} with {@link Z_FINISH} / `true` param).
  */
  result;
  /**
  * Creates a new deflator instance with the specified params. Throws an
  * exception on bad params. See {@link DeflateOptions} for the list of
  * supported options.
  *
  * @example
  * ```javascript
  * import { Deflate } from 'pako'
  *
  * const chunk1 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])
  * const chunk2 = new Uint8Array([10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
  *
  * const deflate = new Deflate({ level: 3 })
  *
  * deflate.push(chunk1, false)
  * deflate.push(chunk2, true)  // true -> last chunk
  *
  * if (deflate.err) throw new Error(deflate.err)
  *
  * console.log(deflate.result)
  * ```
  */
  constructor(options = {}) {
    this.options = Object.assign({}, defaultOptions$1, options);
    const opt = this.options;
    if (opt.raw && opt.windowBits > 0) opt.windowBits = -opt.windowBits;
    else if (opt.gzip && opt.windowBits > 0 && opt.windowBits < 16) opt.windowBits += 16;
    this.err = 0;
    this.msg = "";
    this.ended = false;
    this.started = false;
    this.chunks = [];
    this.result = /* @__PURE__ */ new Uint8Array(0);
    this.strm = new ZStream();
    this.strm.avail_out = 0;
    let status = deflateInit2(this.strm, opt.level, 8, opt.windowBits, opt.memLevel, opt.strategy, opt.legacyHash);
    if (status !== 0) throw new Error(messages_default[status]);
    if (toString$1.call(opt.dictionary) === "[object ArrayBuffer]") opt.dictionary = new Uint8Array(opt.dictionary);
    const dictionary = opt.dictionary;
    if (dictionary.length) {
      if (opt.gzip) throw new Error("dictionary is not supported with gzip");
      status = deflateSetDictionary(this.strm, dictionary);
      if (status !== 0) throw new Error(messages_default[status]);
    }
  }
  /**
  * Sends input data to the deflate pipe, generating {@link Deflate.onData} calls
  * with new compressed chunks. Returns `true` on success. The last data block must
  * have `flush_mode` {@link Z_FINISH} (or `true`). That will flush the internal
  * pending buffers and call {@link Deflate.onEnd}.
  *
  * On failure, calls {@link Deflate.onEnd} with the error code and returns false.
  *
  * @param data input data. Strings will be converted to utf8 byte sequence.
  * @param flush_mode 0..6 for corresponding {@link Z_NO_FLUSH}..{@link Z_TREES} modes.
  *   See constants. Skipped or `false` means {@link Z_NO_FLUSH}, `true` means {@link Z_FINISH}.
  *
  * @example
  * ```javascript
  * push(chunk, false) // push one of data chunks
  * ...
  * push(chunk, true)  // push last chunk
  * ```
  */
  push(data, flush_mode = false) {
    const strm = this.strm;
    const chunkSize = this.options.chunkSize;
    let status;
    let _flush_mode;
    if (this.ended) return false;
    if (typeof flush_mode === "number") _flush_mode = flush_mode;
    else _flush_mode = flush_mode === true ? 4 : 0;
    if (typeof data === "string") strm.input = new TextEncoder().encode(data);
    else if (toString$1.call(data) === "[object ArrayBuffer]") strm.input = new Uint8Array(data);
    else strm.input = data;
    strm.next_in = 0;
    strm.avail_in = strm.input.length;
    if (!this.started) {
      this.started = true;
      this.onStart(strm);
    }
    for (; ; ) {
      if (strm.avail_out === 0) {
        strm.output = new Uint8Array(chunkSize);
        strm.next_out = 0;
        strm.avail_out = chunkSize;
      }
      if ((_flush_mode === 2 || _flush_mode === 3) && strm.avail_out <= 6) {
        this.onData(strm.output.subarray(0, strm.next_out));
        strm.avail_out = 0;
        continue;
      }
      status = deflate$1(strm, _flush_mode);
      if (status === -2) break;
      if (status === 1) {
        if (strm.next_out > 0) this.onData(strm.output.subarray(0, strm.next_out));
        status = deflateEnd(this.strm);
        break;
      }
      if (strm.avail_out === 0) {
        this.onData(strm.output);
        continue;
      }
      if (_flush_mode > 0 && strm.next_out > 0) {
        this.onData(strm.output.subarray(0, strm.next_out));
        strm.avail_out = 0;
        continue;
      }
      if (strm.avail_in === 0) return true;
    }
    this.err = status;
    this.msg = strm.msg || messages_default[status];
    this.ended = true;
    this.onEnd(status);
    return status === 0;
  }
  /**
  * Called once before the first low-level deflate call.
  */
  onStart(strm) {
  }
  /**
  * By default, stores data blocks in the {@link Deflate.chunks} property and glues
  * them in {@link Deflate.onEnd}. Override this handler if you need another behaviour.
  */
  onData(chunk) {
    this.chunks.push(chunk);
  }
  /**
  * Called once after you tell deflate that the input stream is
  * complete ({@link Z_FINISH}). By default, joins the collected {@link Deflate.chunks}
  * into the {@link Deflate.result} property.
  *
  * @param status deflate status. {@link Z_OK} on success, other if not.
  */
  onEnd(status) {
    if (status === 0) this.result = flattenChunks(this.chunks);
    this.chunks = [];
  }
};
function deflate(input, options = {}) {
  const deflator = new Deflate(options);
  deflator.push(input, true);
  if (deflator.err) throw new Error(deflator.msg);
  return deflator.result;
}
var toString = Object.prototype.toString;
var defaultOptions = {
  chunkSize: 1024 * 64,
  windowBits: 15,
  raw: false,
  dictionary: /* @__PURE__ */ new Uint8Array(0)
};
var Inflate = class {
  options;
  /**
  * Error code after inflate finishes. {@link Z_OK} on success.
  * Should be checked when broken data is possible.
  */
  err;
  /** Error message, if {@link Inflate.err} is not {@link Z_OK}. */
  msg;
  /**
  * `true` once the compressed stream has ended. A stream may end before the
  * caller's data does (trailing bytes), so check this to know when to stop
  * pushing - further {@link Inflate.push} calls are no-ops.
  */
  ended;
  started;
  /**
  * Chunks of output data, if {@link Inflate.onData} not overridden.
  * @internal
  */
  chunks;
  strm;
  /**
  * Uncompressed result, generated by default {@link Inflate.onData}
  * and {@link Inflate.onEnd} handlers. Filled after you push last chunk
  * (call {@link Inflate.push} with {@link Z_FINISH} / `true` param).
  */
  result;
  /**
  * Creates a new inflator instance with the specified params. Throws an
  * exception on bad params. See {@link InflateOptions} for the list of
  * supported options.
  *
  * By default, when no options are set, the deflate/gzip data format is
  * autodetected via the wrapper header.
  *
  * @example
  * ```javascript
  * import { Inflate } from 'pako'
  *
  * const chunk1 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])
  * const chunk2 = new Uint8Array([10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
  *
  * const inflate = new Inflate({ level: 3 })
  *
  * inflate.push(chunk1, false)
  * inflate.push(chunk2, true)  // true -> last chunk
  *
  * if (inflate.err) throw new Error(inflate.err)
  *
  * console.log(inflate.result)
  * ```
  */
  constructor(options = {}) {
    this.options = Object.assign({}, defaultOptions, options);
    const opt = this.options;
    if (opt.raw && opt.windowBits >= 0 && opt.windowBits < 16) {
      opt.windowBits = -opt.windowBits;
      if (opt.windowBits === 0) opt.windowBits = -15;
    }
    if (opt.windowBits >= 0 && opt.windowBits < 16 && !options.windowBits) opt.windowBits += 32;
    if (opt.windowBits > 15 && opt.windowBits < 48) {
      if ((opt.windowBits & 15) === 0) opt.windowBits |= 15;
    }
    this.err = 0;
    this.msg = "";
    this.ended = false;
    this.started = false;
    this.chunks = [];
    this.result = /* @__PURE__ */ new Uint8Array(0);
    this.strm = new ZStream();
    this.strm.avail_out = 0;
    let status = inflateInit2(this.strm, opt.windowBits);
    if (status !== 0) throw new Error(messages_default[status]);
    if (toString.call(opt.dictionary) === "[object ArrayBuffer]") opt.dictionary = new Uint8Array(opt.dictionary);
    const dictionary = opt.dictionary;
    if (opt.raw && dictionary.length) {
      status = inflateSetDictionary(this.strm, dictionary);
      if (status !== 0) throw new Error(messages_default[status]);
    }
  }
  /**
  * Sends input data to the inflate pipe, generating {@link Inflate.onData} calls
  * with new output chunks. Returns `true` on success. If end of stream is
  * detected, {@link Inflate.onEnd} will be called.
  *
  * `flush_mode` is not needed for normal operation, because end of stream
  * is detected automatically. Pass {@link Z_SYNC_FLUSH} to force the decoder
  * to emit all currently available output — handy when you need to decode
  * data frame-by-frame from a long-running stream.
  *
  * On failure, calls {@link Inflate.onEnd} with the error code and returns false.
  *
  * Once the stream has ended (a compressed stream may end before your data
  * does), further `push` calls are no-ops and return whether the decode
  * finished successfully. The final outcome is in {@link Inflate.result},
  * {@link Inflate.err} and {@link Inflate.msg}.
  *
  * @param flush_mode 0..6 for corresponding {@link Z_NO_FLUSH}..{@link Z_TREES}
  *   flush modes. See constants. Skipped or `false` means {@link Z_NO_FLUSH},
  *   `true` means {@link Z_FINISH}.
  *
  * @example
  * ```javascript
  * push(chunk, false) // push one of data chunks
  * ...
  * push(chunk, true)  // push last chunk
  * ```
  */
  push(data, flush_mode = false) {
    const strm = this.strm;
    const chunkSize = this.options.chunkSize;
    let status;
    let _flush_mode;
    let last_avail_out;
    if (this.ended) return this.err === 0;
    if (typeof flush_mode === "number") _flush_mode = flush_mode;
    else _flush_mode = flush_mode === true ? 4 : 0;
    if (toString.call(data) === "[object ArrayBuffer]") strm.input = new Uint8Array(data);
    else strm.input = data;
    strm.next_in = 0;
    strm.avail_in = strm.input.length;
    if (!this.started) {
      this.started = true;
      this.onStart(strm);
    }
    for (; ; ) {
      if (strm.avail_out === 0) {
        strm.output = new Uint8Array(chunkSize);
        strm.next_out = 0;
        strm.avail_out = chunkSize;
      }
      status = inflate$1(strm, _flush_mode);
      if (status === 2) {
        const dictionary = this.options.dictionary;
        if (dictionary.length) {
          status = inflateSetDictionary(strm, dictionary);
          if (status === 0) status = inflate$1(strm, _flush_mode);
          else if (status === -3) status = 2;
        }
      }
      while (strm.avail_in > 0 && status === 1 && strm.state.wrap & 2 && strm.state.flags !== 0 && strm.input[strm.next_in] !== 0) {
        inflateReset(strm);
        status = inflate$1(strm, _flush_mode);
      }
      if (status === -2 || status === -3 || status === 2 || status === -4) break;
      last_avail_out = strm.avail_out;
      if (strm.next_out) {
        if (strm.avail_out === 0 || status === 1 || _flush_mode > 0) {
          this.onData(strm.output.length === strm.next_out ? strm.output : strm.output.subarray(0, strm.next_out));
          strm.avail_out = 0;
          strm.next_out = 0;
        }
      }
      if ((status === 0 || status === -5) && last_avail_out === 0) continue;
      if (status === 1) {
        status = inflateEnd(this.strm);
        break;
      }
      if (strm.avail_in === 0) {
        if (_flush_mode === 4) {
          status = inflateEnd(this.strm);
          if (status === 0) status = -5;
          break;
        }
        return true;
      }
    }
    this.err = status;
    this.msg = strm.msg || messages_default[status];
    this.ended = true;
    this.onEnd(status);
    return status === 0;
  }
  /**
  * Called once before the first low-level inflate call.
  *
  * Override this handler to attach low-level inflate state, for example to read
  * gzip header metadata:
  *
  * ```javascript
  * import { Inflate, GZheader, zlibInflateGetHeader } from 'pako'
  *
  * const inflator = new Inflate()
  *
  * inflator.onStart = function (strm) {
  *   this.header = new GZheader()
  *   zlibInflateGetHeader(strm, this.header)
  * }
  *
  * inflator.push(data, true)
  * console.log(inflator.header.name)
  * ```
  */
  onStart(strm) {
  }
  /**
  * By default, stores data blocks in the {@link Inflate.chunks} property and glues
  * them in {@link Inflate.onEnd}. Override this handler if you need another behaviour.
  *
  * @param chunk output data.
  */
  onData(chunk) {
    this.chunks.push(chunk);
  }
  /**
  * Called after you tell inflate that the input stream is
  * complete ({@link Z_FINISH}). By default, joins the collected {@link Inflate.chunks},
  * frees memory and fills the {@link Inflate.result} property.
  *
  * @param status inflate status. {@link Z_OK} on success, other if not.
  */
  onEnd(status) {
    if (status === 0) this.result = flattenChunks(this.chunks);
    this.chunks = [];
  }
};

// src/engine/packio.ts
var OBJ_OFS_DELTA = 6;
var OBJ_REF_DELTA = 7;
function inflateOne(buf, start) {
  const inf = new Inflate();
  for (let i = start; i < buf.length; i++) {
    inf.push(buf.subarray(i, i + 1));
    if (inf.ended) {
      if (inf.err >= 0) return { data: new Uint8Array(inf.result), next: i + 1 };
      throw new Error(`zlib stream failed at byte ${i}, pako err ${inf.err}`);
    }
  }
  inf.push(
    new Uint8Array(0),
    4
    /* Z_FINISH: flush what remains, no more input is coming */
  );
  if (inf.ended && inf.err === 1) return { data: new Uint8Array(inf.result), next: buf.length };
  throw new Error("unterminated zlib stream in pack");
}
function readObjHeader(buf, pos) {
  let b = buf[pos++];
  const type = b >> 4 & 7;
  let size = b & 15;
  let shift = 4;
  while (b & 128) {
    b = buf[pos++];
    size |= (b & 127) << shift;
    shift += 7;
  }
  return { type, size, next: pos };
}
function applyDelta(base, delta) {
  let p = 0;
  const readVarint = () => {
    let v = 0, shift = 0, b;
    do {
      b = delta[p++];
      v |= (b & 127) << shift;
      shift += 7;
    } while (b & 128);
    return v;
  };
  const srcSize = readVarint();
  const targetSize = readVarint();
  if (srcSize !== base.length) throw new Error(`delta base size mismatch: ${srcSize} != ${base.length}`);
  const out = new Uint8Array(targetSize);
  let o = 0;
  while (p < delta.length) {
    const op = delta[p++];
    if (op & 128) {
      let offset = 0, size = 0;
      if (op & 1) offset |= delta[p++];
      if (op & 2) offset |= delta[p++] << 8;
      if (op & 4) offset |= delta[p++] << 16;
      if (op & 8) offset |= delta[p++] << 24;
      if (op & 16) size |= delta[p++];
      if (op & 32) size |= delta[p++] << 8;
      if (op & 64) size |= delta[p++] << 16;
      if (size === 0) size = 65536;
      out.set(base.subarray(offset, offset + size), o);
      o += size;
    } else if (op > 0) {
      out.set(delta.subarray(p, p + op), o);
      p += op;
      o += op;
    } else {
      throw new Error("invalid delta opcode 0");
    }
  }
  if (o !== targetSize) throw new Error(`delta produced ${o} bytes, expected ${targetSize}`);
  return out;
}
async function verifyPackTrailer(buf) {
  const digest = await sha1Hex([buf.subarray(0, buf.length - 20)]);
  const trailer = [...buf.subarray(buf.length - 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (digest !== trailer) throw new Error("pack trailer checksum mismatch");
}
async function parsePack(buf, externalBase) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 32 || new TextDecoder().decode(buf.subarray(0, 4)) !== "PACK") throw new Error("not a packfile");
  const version = dv.getUint32(4);
  if (version !== 2 && version !== 3) throw new Error(`unsupported pack version ${version}`);
  const count = dv.getUint32(8);
  await verifyPackTrailer(buf);
  const raw2 = [];
  let pos = 12;
  for (let i = 0; i < count; i++) {
    const startOfs = pos;
    const hdr = readObjHeader(buf, pos);
    pos = hdr.next;
    const entry = { type: hdr.type, data: new Uint8Array(0), startOfs };
    if (hdr.type === OBJ_OFS_DELTA) {
      let c = buf[pos++];
      let ofs = c & 127;
      while (c & 128) {
        c = buf[pos++];
        ofs = ofs + 1 << 7 | c & 127;
      }
      entry.baseOfs = startOfs - ofs;
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      entry.data = inflated.data;
    } else if (hdr.type === OBJ_REF_DELTA) {
      entry.baseRef = [...buf.subarray(pos, pos + 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
      pos += 20;
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      entry.data = inflated.data;
    } else {
      const inflated = inflateOne(buf, pos);
      pos = inflated.next;
      if (inflated.data.length !== hdr.size) {
        throw new Error(`object size mismatch: got ${inflated.data.length}, header says ${hdr.size}`);
      }
      entry.data = inflated.data;
    }
    raw2.push(entry);
  }
  const bySha = /* @__PURE__ */ new Map();
  const byStart = /* @__PURE__ */ new Map();
  let pending = raw2;
  while (pending.length) {
    const next = [];
    let progress = false;
    for (const e of pending) {
      if (e.type === OBJ_OFS_DELTA || e.type === OBJ_REF_DELTA) {
        let base = e.baseRef ? bySha.get(e.baseRef) : byStart.get(e.baseOfs);
        if (!base && e.baseRef && externalBase) {
          const found = await externalBase(e.baseRef);
          if (found) base = found;
        }
        if (!base) {
          next.push(e);
          continue;
        }
        const data = applyDelta(base.data, e.data);
        const sha = await sha1Hex([new TextEncoder().encode(`blob ${data.length}\0`), data]);
        const obj = { type: base.type, data };
        bySha.set(sha, obj);
        byStart.set(e.startOfs, obj);
        e.sha = sha;
        progress = true;
      } else {
        const type = OBJ_NUM_TYPE[e.type];
        const sha = await sha1Hex([new TextEncoder().encode(`${type} ${e.data.length}\0`), e.data]);
        bySha.set(sha, { type, data: e.data });
        byStart.set(e.startOfs, { type, data: e.data });
        e.sha = sha;
        progress = true;
      }
    }
    if (!progress) throw new Error("pack contains an unresolvable delta chain");
    pending = next;
  }
  const out = [];
  for (const e of raw2) {
    const obj = byStart.get(e.startOfs);
    out.push({ type: obj.type, data: obj.data });
  }
  return out;
}
function encodeObjHeader(typeNum, size) {
  const bytes = [];
  let b = typeNum << 4 | size & 15;
  size >>>= 4;
  while (size > 0) {
    bytes.push(b | 128);
    b = size & 127;
    size >>>= 7;
  }
  bytes.push(b);
  return new Uint8Array(bytes);
}
async function buildPack(objects) {
  const chunks = [];
  const head = new Uint8Array(12);
  new DataView(head.buffer).setUint32(0, 1346454347);
  new DataView(head.buffer).setUint32(4, 2);
  new DataView(head.buffer).setUint32(8, objects.length);
  chunks.push(head);
  for (const obj of objects) {
    chunks.push(encodeObjHeader(OBJ_TYPE_NUM[obj.type], obj.data.length));
    chunks.push(deflate(obj.data, { level: 6 }));
  }
  const digest = await sha1Hex(chunks);
  chunks.push(new Uint8Array(digest.match(/.{2}/g).map((h) => parseInt(h, 16))));
  return concatBytes(chunks);
}
function concatBytes(chunks) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

// src/engine/gitprotocol.ts
var AGENT = "agent=kern/1";
function pkt(text) {
  return encodePkt(text);
}
function hex(raw2) {
  return [...raw2].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function isZero(sha) {
  return sha === ZERO_SHA || /^0+$/.test(sha);
}
function parseFetchBody(body) {
  const pkts = decodePktStream(body);
  const req = { wants: [], haves: [], done: false };
  let seenFlush = false;
  for (const p of pkts) {
    if (p.flush) {
      seenFlush = true;
      continue;
    }
    const line = new TextDecoder().decode(p.data).trim();
    if (line === "done") {
      req.done = true;
      break;
    }
    if (line.startsWith("want ")) {
      const caps = splitCapabilities(p.data);
      const sha = caps.text.slice("want ".length).trim().split(" ")[0];
      req.wants.push({ sha, caps: caps.caps });
    } else if (line.startsWith("have ")) {
      req.haves.push(line.slice("have ".length).trim());
    } else if (line.startsWith("shallow ") || line.startsWith("deepen")) {
      throw new Error("shallow fetch is not supported by this server");
    }
  }
  if (!seenFlush && req.wants.length) throw new Error("want list not terminated by flush");
  return req;
}
function parseTree(data) {
  const entries = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < data.length) {
    const sp = data.indexOf(32, pos);
    const nul = data.indexOf(0, sp);
    if (sp < 0 || nul < 0) throw new Error("malformed tree object");
    const mode = decoder.decode(data.subarray(pos, sp));
    const name = decoder.decode(data.subarray(sp + 1, nul));
    const sha = hex(data.subarray(nul + 1, nul + 21));
    pos = nul + 21;
    entries.push({ mode, name, sha });
  }
  return entries;
}
function parseCommitRefs(data) {
  const text = new TextDecoder().decode(data);
  const refs = { parents: [] };
  for (const line of text.split("\n")) {
    if (line.startsWith("tree ")) refs.tree = line.slice(5).trim();
    else if (line.startsWith("parent ")) refs.parents.push(line.slice(7).trim());
    else if (line.startsWith("object ")) refs.object = line.slice(7).trim();
    else if (line === "") break;
  }
  return refs;
}
async function objectClosure(store, roots) {
  const visited = /* @__PURE__ */ new Set();
  const queue = [...roots];
  while (queue.length) {
    const sha = queue.shift();
    if (visited.has(sha)) continue;
    visited.add(sha);
    const obj = await store.getObject(sha);
    if (!obj) throw new Error(`missing object ${sha} referenced by history`);
    if (obj.type === "commit" || obj.type === "tag") {
      const refs = parseCommitRefs(obj.data);
      if (refs.tree) queue.push(refs.tree);
      queue.push(...refs.parents);
      if (refs.object) queue.push(refs.object);
    } else if (obj.type === "tree") {
      for (const e of parseTree(obj.data)) {
        if (e.mode === "160000") continue;
        queue.push(e.sha);
      }
    }
  }
  const out = /* @__PURE__ */ new Map();
  for (const sha of visited) {
    const obj = await store.getObject(sha);
    if (obj) out.set(sha, { type: obj.type });
  }
  return out;
}
async function buildAdvertisement(store, service) {
  const refs = await store.listRefs();
  const head = await store.getHead();
  let caps;
  if (service === "git-upload-pack") caps = AGENT;
  else caps = `report-status delete-refs ${AGENT}`;
  const lines = [];
  if (head) {
    const headSha = await store.getRef(head);
    if (headSha) {
      lines.push(pkt(`${headSha} HEAD\0${caps} symref=HEAD:${head}`));
    }
  }
  const sorted = [...refs.entries()].filter(([name]) => name !== "HEAD").sort(([a], [b]) => a.localeCompare(b));
  let first = lines.length === 0;
  for (const [name, sha] of sorted) {
    lines.push(first ? pkt(`${sha} ${name}\0${caps}`) : pkt(`${sha} ${name}`));
    first = false;
  }
  if (lines.length === 0) {
    lines.push(pkt(`${ZERO_SHA} capabilities^{}\0${caps}${head ? ` symref=HEAD:${head}` : ""}`));
  }
  lines.push(FLUSH_PKT);
  return concatBytes(lines);
}
async function smartAdvertisement(store, service) {
  return concatBytes([pkt(`# service=${service}
`), FLUSH_PKT, await buildAdvertisement(store, service)]);
}
async function handleUploadPack(store, body) {
  const req = parseFetchBody(body);
  const out = [];
  if (req.wants.length === 0) throw new Error("no wants in request");
  for (const w of req.wants) {
    if (isZero(w.sha)) continue;
    if (!await store.hasObject(w.sha)) {
      return concatBytes([pkt(`ERR upload-pack: not our ref ${w.sha}
`), FLUSH_PKT]);
    }
  }
  let lastCommon = null;
  for (const have of req.haves) {
    if (await store.hasObject(have)) lastCommon = have;
  }
  out.push(pkt(req.done && lastCommon ? `ACK ${lastCommon}
` : "NAK\n"));
  if (req.done) {
    const closure = await objectClosure(store, req.wants.map((w) => w.sha));
    const objects = [];
    for (const [sha, info] of closure) {
      const obj = await store.getObject(sha);
      if (obj) objects.push({ type: obj.type, data: obj.data });
    }
    out.push(await buildPack(objects));
  }
  return concatBytes(out);
}
async function handleReceivePack(store, body) {
  const { pkts, restOffset } = decodeCommandSection(body);
  const commands = [];
  let reportStatus = false;
  pkts.forEach((p, i) => {
    const caps = splitCapabilities(p.data);
    if (i === 0 && caps.caps.includes("report-status")) reportStatus = true;
    const parts = caps.text.split(" ");
    if (parts.length < 3) throw new Error(`malformed update command: ${caps.text}`);
    commands.push({ oldSha: parts[0], newSha: parts[1], ref: parts.slice(2).join(" ") });
  });
  const pack = body.subarray(restOffset);
  if (pack.length) {
    const objects = await parsePack(pack, (sha) => store.getObject(sha));
    for (const obj of objects) await store.putObject(obj.type, obj.data);
  }
  const results = [];
  for (const cmd of commands) {
    if (isZero(cmd.newSha)) {
      await store.setRef(cmd.ref, null);
      results.push({ ref: cmd.ref, ok: true });
      continue;
    }
    const current = await store.getRef(cmd.ref);
    const expected = isZero(cmd.oldSha) ? null : cmd.oldSha;
    if (current !== expected) {
      results.push({ ref: cmd.ref, ok: false, reason: "remote ref updated since fetch" });
      continue;
    }
    if (!await store.hasObject(cmd.newSha)) {
      results.push({ ref: cmd.ref, ok: false, reason: "missing new objects after pack ingest" });
      continue;
    }
    await store.setRef(cmd.ref, cmd.newSha);
    results.push({ ref: cmd.ref, ok: true });
  }
  if (!reportStatus) return { response: new Uint8Array(0), commands };
  const out = [pkt("unpack ok\n")];
  for (const r of results) out.push(pkt(r.ok ? `ok ${r.ref}
` : `ng ${r.ref} ${r.reason}
`));
  out.push(FLUSH_PKT);
  return { response: concatBytes(out), commands };
}

// src/engine/do.ts
var MAX_BODY_BYTES = 64 * 1024 * 1024;
var KernRepo = class {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.store = new DoStore(state.storage);
    this.store.ensureSchema();
  }
  state;
  env;
  store;
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/init") {
      return new Response("ok");
    }
    if (path.endsWith("/info/refs")) {
      const service = url.searchParams.get("service");
      if (service !== "git-upload-pack" && service !== "git-receive-pack") {
        return new Response("unsupported git service", { status: 400 });
      }
      const body = await smartAdvertisement(this.store, service);
      return new Response(body, { headers: { "Content-Type": `application/x-${service}-advertisement` } });
    }
    if (path.endsWith("/git-upload-pack") || path.endsWith("/git-receive-pack")) {
      const service = path.endsWith("/git-upload-pack") ? "upload" : "receive";
      if ((request.headers.get("Content-Length") ?? "0") && parseInt(request.headers.get("Content-Length"), 10) > MAX_BODY_BYTES) {
        return new Response("pack too large for this server", { status: 413 });
      }
      const buf = new Uint8Array(await request.arrayBuffer());
      try {
        if (service === "upload") {
          const out = await handleUploadPack(this.store, buf);
          return new Response(out, { headers: { "Content-Type": "application/x-git-upload-pack-result" } });
        }
        const { response, commands } = await handleReceivePack(this.store, buf);
        return new Response(response, { headers: { "Content-Type": "application/x-git-receive-pack-result" } });
      } catch (err2) {
        return new Response(`git engine error: ${err2.message}`, { status: 500 });
      }
    }
    return new Response("not found", { status: 404 });
  }
};

// src/registry.ts
var KernRegistry = class {
  constructor(state) {
    this.state = state;
    state.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS repos (
        name TEXT PRIMARY KEY,
        description TEXT NOT NULL DEFAULT '',
        is_private INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tokens (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        scope TEXT NOT NULL CHECK (scope IN ('read', 'write', 'admin')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER,
        revoked_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_tokens_hash ON tokens (token_hash);
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log (at);
    `);
  }
  state;
  async fetch(request) {
    if (request.method !== "POST") {
      return new Response("registry speaks JSON over POST", { status: 405 });
    }
    const { op, args } = await request.json();
    try {
      return Response.json({ ok: true, data: await this.dispatch(String(op), args ?? {}) });
    } catch (err2) {
      return Response.json({ ok: false, error: err2.message });
    }
  }
  async dispatch(op, args) {
    switch (op) {
      case "getRepo":
        return this.one("SELECT name, description, is_private, created_at FROM repos WHERE name = ?", [args.name]);
      case "listRepos":
        return this.all("SELECT name, description, is_private, created_at FROM repos ORDER BY created_at DESC");
      case "createRepo": {
        if (this.one("SELECT 1 FROM repos WHERE name = ?", [args.name])) return { created: false };
        this.state.storage.sql.exec("INSERT INTO repos (name, description, is_private, created_at) VALUES (?, ?, 1, ?)", args.name, args.description, args.created_at);
        return { created: true };
      }
      case "setRepoVisibility": {
        this.state.storage.sql.exec("UPDATE repos SET is_private = ? WHERE name = ?", args.is_private ? 1 : 0, args.name);
        return this.one("SELECT name, description, is_private, created_at FROM repos WHERE name = ?", [args.name]);
      }
      case "audit":
        this.state.storage.sql.exec("INSERT INTO audit_log (at, action, detail) VALUES (?, ?, ?)", args.at, args.action, args.detail);
        return {};
      case "insertToken": {
        const row = args.row;
        this.state.storage.sql.exec("INSERT INTO tokens (id, token_hash, name, scope, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)", row.id, row.token_hash, row.name, row.scope, row.created_at, row.expires_at);
        return {};
      }
      case "lookupTokenByHash":
        return this.one("SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens WHERE token_hash = ?", [args.hash]);
      case "revokeToken": {
        const row = this.one("SELECT revoked_at FROM tokens WHERE id = ?", [args.id]);
        if (!row || row.revoked_at !== null) return { revoked: false };
        this.state.storage.sql.exec("UPDATE tokens SET revoked_at = ? WHERE id = ?", args.at, args.id);
        return { revoked: true };
      }
      case "listTokens":
        return this.all("SELECT id, token_hash, name, scope, created_at, expires_at, revoked_at FROM tokens ORDER BY created_at DESC");
      default:
        throw new Error(`unknown registry op "${op}"`);
    }
  }
  one(sql, params = []) {
    const rows = this.state.storage.sql.exec(sql, ...params).toArray();
    return rows.length ? rows[0] : null;
  }
  all(sql, params = []) {
    return this.state.storage.sql.exec(sql, ...params).toArray();
  }
};

// src/index.ts
var app = new Hono3();
app.get(
  "/kern/health",
  (c) => c.json({
    ok: true,
    // Naming the engine state here is deliberate: the first deploy should
    // answer "is storage reachable" from curl, not from reading logs.
    engine: c.env.REPOS ? "durable-objects" : "unconfigured"
  })
);
app.post("/kern/repos", requireScope("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const name = (body.name ?? "").trim();
  if (!REPO_NAME_RE.test(name)) {
    return c.json({ error: `invalid repo name "${name}"` }, 400);
  }
  if (await getRepo(c.env, name)) {
    return c.json({ error: `repo "${name}" already exists` }, 409);
  }
  try {
    await engineFor(c.env).create(name);
    await createRepo(c.env, name, body.description?.slice(0, 200) ?? "");
    await audit(c.env, "repo:create", `${name} by ${c.get("token").name}`);
    return c.json({ name, clone_url: `/${name}.git` }, 201);
  } catch (err2) {
    return c.json({ error: err2.message }, 502);
  }
});
app.patch("/kern/repos/:name", requireScope("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.is_private !== "boolean") {
    return c.json({ error: 'body must be {"is_private": <boolean>}' }, 400);
  }
  const name = c.req.param("name") ?? "";
  const row = await setRepoVisibility(c.env, name, body.is_private);
  if (!row) return c.json({ error: "no such repo" }, 404);
  await audit(c.env, "repo:visibility", `${name} -> ${body.is_private ? "private" : "public"} by ${c.get("token").name}`);
  return c.json(row);
});
app.post("/kern/tokens", requireScope("admin"), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const scope = body.scope === "read" || body.scope === "admin" ? body.scope : "write";
  const { row, plaintext } = await mintToken(c.env, body.name?.slice(0, 100) ?? "", scope, body.ttl ?? null);
  await audit(c.env, "token:mint", `id=${row.id} scope=${scope} by ${c.get("token").name}`);
  return c.json({ id: row.id, scope: row.scope, expires_at: row.expires_at, token: plaintext }, 201);
});
app.get("/kern/tokens", requireScope("admin"), async (c) => c.json(await listTokens(c.env)));
app.delete("/kern/tokens/:id", requireScope("admin"), async (c) => {
  const ok = await revokeToken(c.env, c.req.param("id") ?? "");
  return ok ? c.json({ revoked: c.req.param("id") }) : c.json({ error: "no such live token" }, 404);
});
app.get("/:repo{[^/]+}/info/refs", requireGitRead(), handleInfoRefs);
app.post("/:repo{[^/]+}/git-upload-pack", requireGitRead(), handlePack);
app.post("/:repo{[^/]+}/git-receive-pack", requireScope("write"), handlePack);
app.get("/ui", async (c) => {
  const token = await resolveToken(c);
  if (!token) return loginPage();
  c.set("token", token);
  return dashboard(c);
});
app.post("/ui/login", login);
app.post("/ui/repos", requireScope("write"), createRepoForm);
app.get("/docs", (c) => {
  const wants = c.req.query("format") === "md" || (c.req.header("Accept") ?? "").includes("text/markdown");
  return wants ? docsText() : docsPage();
});
app.get("/llms.txt", () => docsText());
app.get("/:repo{[^/]+}", repoPage);
app.get(
  "/",
  (c) => new Response(LANDING, { headers: { "Content-Type": "text/html; charset=utf-8" } })
);
var index_default = app;
export {
  KernRegistry,
  KernRepo,
  index_default as default
};
