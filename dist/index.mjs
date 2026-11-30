// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = (arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};

// node_modules/hono/dist/utils/body.js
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
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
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

// node_modules/hono/dist/utils/url.js
var splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
};
var splitRoutingPath = (routePath2) => {
  const { groups, path } = extractGroupsFromPath(routePath2);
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
        new RegExp(`^(?:${match2[2]})(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^(?:${match2[2]})$`)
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
var decodeURIWithPreservedPercent = (value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value);
var getPath = (request) => {
  const url = request.url;
  const start = url.charCodeAt(0) === 47 ? 0 : url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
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
  if (!multiple && key && !/[%+&=]/.test(key)) {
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

// node_modules/hono/dist/request.js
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

// node_modules/hono/dist/utils/html.js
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

// node_modules/hono/dist/context.js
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
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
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

// node_modules/hono/dist/compose.js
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

// node_modules/hono/dist/helper/route/index.js
var matchedRoutes = (c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route);
var routePath = (c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "";

// node_modules/hono/dist/router.js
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

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = (path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47) index--;
  return path.length - index;
};
var getPathPrefixLength = (c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else length += part.length + 1;
  }
  return length;
};
var createMountedRequest = (c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {
    let decoded;
    try {
      decoded = decodeURI(path);
    } catch {
    }
    if (decoded === void 0) {
      if (tryDecode(url.pathname, (value) => decodeURI(value.replace(/%25/g, "%2525"))) !== path) throw new HTTPException(400, { message: "Invalid mounted path" });
    }
  }
  return new Request(url, c.req.raw);
};

// node_modules/hono/dist/hono-base.js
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
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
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
    const defaultReplaceRequest = (c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    };
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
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

// node_modules/hono/dist/router/utils.js
var createNullObject = () => /* @__PURE__ */ Object.create(null);

// node_modules/hono/dist/router/reg-exp-router/matcher.js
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

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class Node2 {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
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
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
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

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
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

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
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
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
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

// node_modules/hono/dist/router/trie-router/node.js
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
    const methodMap = createNullObject();
    methodMap[method] = {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    };
    curNode.#methods.push(methodMap);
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

// node_modules/hono/dist/router/trie-router/router.js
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

// node_modules/hono/dist/hono.js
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
var landing_default = `<!DOCTYPE html><html data-dpl-id="dpl_7EzQuhyumUdPsbcbjWHM6djWe18p" lang="en" class="light E1w5sW_variable" data-scroll-behavior="smooth"><head><meta charSet="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><link rel="preload" href="/assets/fonts/MSaansVF.woff2" as="font" crossorigin="" type="font/woff2"/><style data-inlined="/mobbin-marketing-pages/_next/static/immutable/chunks/1k6xfzf-m3k_2.css">
@font-face{font-family:saans;src:url("/assets/fonts/MSaansVF.woff2")format("woff2");font-display:swap;font-weight:100 900}@font-face{font-family:saans Fallback;src:local(Arial);ascent-override:95.72%;descent-override:22.67%;line-gap-override:0.0%;size-adjust:99.25%}.E1w5sW_className{font-family:saans,saans Fallback}.E1w5sW_variable{--font-saans:"saans", "saans Fallback"}
.F0aUUW_spinner{--spinner-animation-duration:.8s;opacity:.65;width:16px;height:16px;display:block;position:relative}.F0aUUW_spinnerLeaf{width:12.5%;height:100%;animation:F0aUUW_spinner-leaf-fade var(--spinner-animation-duration) linear infinite;position:absolute;top:0;left:43.75%}.F0aUUW_spinnerLeaf:before{content:"";border-radius:1px;width:100%;height:30%;display:block}.F0aUUW_spinnerLeaf:where(:first-child){animation-delay:calc(-8 / 8 * var(--spinner-animation-duration));transform:rotate(0)}.F0aUUW_spinnerLeaf:where(:nth-child(2)){animation-delay:calc(-7 / 8 * var(--spinner-animation-duration));transform:rotate(45deg)}.F0aUUW_spinnerLeaf:where(:nth-child(3)){animation-delay:calc(-6 / 8 * var(--spinner-animation-duration));transform:rotate(90deg)}.F0aUUW_spinnerLeaf:where(:nth-child(4)){animation-delay:calc(-5 / 8 * var(--spinner-animation-duration));transform:rotate(135deg)}.F0aUUW_spinnerLeaf:where(:nth-child(5)){animation-delay:calc(-4 / 8 * var(--spinner-animation-duration));transform:rotate(180deg)}.F0aUUW_spinnerLeaf:where(:nth-child(6)){animation-delay:calc(-3 / 8 * var(--spinner-animation-duration));transform:rotate(225deg)}.F0aUUW_spinnerLeaf:where(:nth-child(7)){animation-delay:calc(-2 / 8 * var(--spinner-animation-duration));transform:rotate(270deg)}.F0aUUW_spinnerLeaf:where(:nth-child(8)){animation-delay:calc(-1 / 8 * var(--spinner-animation-duration));transform:rotate(315deg)}@keyframes F0aUUW_spinner-leaf-fade{0%{opacity:1}to{opacity:.25}}
.QKprBG_accordion_content[data-state=open]{animation:QKprBG_slide-down var(--tw-in-duration,.3s) ease-in-out}.QKprBG_accordion_content[data-state=closed]{animation:QKprBG_slide-up var(--tw-in-duration,.3s) ease-in-out}@keyframes QKprBG_slide-down{0%{height:0}to{height:var(--radix-accordion-content-height)}}@keyframes QKprBG_slide-up{0%{height:var(--radix-accordion-content-height)}to{height:0}}
@keyframes J7_JWW_reveal{0%{opacity:0;filter:blur(8px);transform:translateY(40px)}}.J7_JWW_video{will-change:transform, opacity, filter;animation:.8s .7s both J7_JWW_reveal}.J7_JWW_surface{will-change:transform, opacity, filter;animation:.8s 1.35s both J7_JWW_reveal}@media (prefers-reduced-motion:reduce){.J7_JWW_video,.J7_JWW_surface{animation:none}}
@keyframes _2bEqkq_titleReveal{0%{opacity:.15;filter:blur(8px);transform:translateY(.25em)}}@keyframes _2bEqkq_supportingReveal{0%{opacity:0;filter:blur(8px);transform:translateY(12px)}}@keyframes _2bEqkq_surfaceReveal{0%{opacity:0;filter:blur(8px);transform:translateY(40px)}}._2bEqkq_heroTitleLine{margin:-24px;padding:24px;animation:.5s backwards _2bEqkq_titleReveal;display:block}._2bEqkq_heroTitleLineSecond{animation-delay:60ms}._2bEqkq_heroTitleLineThird{animation-delay:.12s}._2bEqkq_heroSupportingReveal{will-change:transform, opacity, filter;animation:.5s .18s both _2bEqkq_supportingReveal}._2bEqkq_heroImageSurfaceReveal{will-change:transform, opacity, filter;animation:.5s .18s both _2bEqkq_surfaceReveal}@media (prefers-reduced-motion:reduce){._2bEqkq_heroTitleLine,._2bEqkq_heroSupportingReveal,._2bEqkq_heroImageSurfaceReveal{opacity:1;filter:none;animation:none;transform:none}}
.nCd3kq_stage{padding-top:112px}.nCd3kq_space{aspect-ratio:249/54}.nCd3kq_letters{aspect-ratio:249/54;transform:translateY(8px)}@media (min-width:768px){.nCd3kq_stage{padding-top:144px}}@media (max-width:1199px) and (max-height:700px){.nCd3kq_stage{padding-top:88px}}@media (min-width:1200px){.nCd3kq_stage{padding-top:190px}.nCd3kq_space{aspect-ratio:249/28.08}.nCd3kq_letters{transform:translateY(48%)}}
@keyframes NGuRoW_nameIn{0%{opacity:0;filter:blur(4px);transform:translate(40px)}}@keyframes NGuRoW_nameOut{to{opacity:0;filter:blur(4px);transform:translate(-40px)}}.NGuRoW_nameIn{animation:.7s cubic-bezier(.19,1,.22,1) both NGuRoW_nameIn}.NGuRoW_nameOut{animation:.7s cubic-bezier(.19,1,.22,1) both NGuRoW_nameOut}@media (prefers-reduced-motion:reduce){.NGuRoW_nameIn,.NGuRoW_nameOut{animation:none}.NGuRoW_nameOut{visibility:hidden}}
.KHjLKa_header{--mobile-header-height:92px}.KHjLKa_primaryNav,.KHjLKa_mobileNav{background:color-mix(in srgb, var(--color-background-primary) 90%, transparent);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}.KHjLKa_primaryNav{border-bottom:1px solid #0000;height:92px;transition-property:height,border-color;transition-duration:.3s;transition-timing-function:cubic-bezier(.33,1,.68,1)}.KHjLKa_mobileBar{height:var(--mobile-header-height);transition:height .3s cubic-bezier(.33,1,.68,1)}.KHjLKa_mobileBar:after{content:"";background:0 0;height:1px;transition:background-color .3s cubic-bezier(.33,1,.68,1);position:absolute;bottom:-1px;left:0;right:0}.KHjLKa_mobileMenu{height:calc(100dvh - var(--mobile-header-height));overflow:hidden}.KHjLKa_header[data-scrolled=true] .KHjLKa_primaryNav{border-bottom-color:var(--color-border-secondary);height:68px}.KHjLKa_header[data-scrolled=true]{--mobile-header-height:68px}.KHjLKa_header[data-scrolled=true] .KHjLKa_mobileBar:after,.KHjLKa_header[data-mobile-open=true] .KHjLKa_mobileBar:after{background-color:var(--color-border-secondary)}@media (prefers-reduced-motion:reduce){.KHjLKa_primaryNav{transition-property:border-color;transition-duration:.2s;transition-timing-function:ease-out}.KHjLKa_mobileBar,.KHjLKa_mobileBar:after{transition:none}}:is(html[data-mobbin-session] .KHjLKa_loggedOutOnly,html:not([data-mobbin-session]) .KHjLKa_loggedInOnly){display:none}
.k9q0sG_listIn{animation:.42s cubic-bezier(.25,1,.5,1) both k9q0sG_list-in}.k9q0sG_listOut{animation:.1s cubic-bezier(.4,0,1,1) both k9q0sG_list-out}@keyframes k9q0sG_list-in{0%{opacity:0;transform:translateY(4px)}}@keyframes k9q0sG_list-out{to{opacity:0;transform:translateY(4px)}}.k9q0sG_backdrop{-webkit-mask-image:linear-gradient(#0000,#00000080 25%,#000 50%);mask-image:linear-gradient(#0000,#00000080 25%,#000 50%)}.k9q0sG_backdropIn{animation:.5s cubic-bezier(.25,1,.5,1) both k9q0sG_backdrop-in}.k9q0sG_backdropOut{animation:.2s cubic-bezier(.4,0,1,1) both k9q0sG_backdrop-out}@keyframes k9q0sG_backdrop-in{0%{opacity:0}}@keyframes k9q0sG_backdrop-out{to{opacity:0}}@media (prefers-reduced-motion:reduce){.k9q0sG_backdropIn{animation:none}.k9q0sG_backdropOut{animation-duration:1ms}.k9q0sG_listIn{animation:none}.k9q0sG_listOut{animation-duration:1ms}}.k9q0sG_enterUp{animation:.72s cubic-bezier(.22,1,.36,1) .2s both k9q0sG_enter-up}.k9q0sG_enterDown{animation:.72s cubic-bezier(.22,1,.36,1) .2s both k9q0sG_enter-down}.k9q0sG_exitUp{animation:.56s cubic-bezier(.22,1,.36,1) both k9q0sG_exit-up}.k9q0sG_exitDown{animation:.56s cubic-bezier(.22,1,.36,1) both k9q0sG_exit-down}@keyframes k9q0sG_enter-up{0%{opacity:0;filter:blur(3px);transform:translateY(6px)}}@keyframes k9q0sG_enter-down{0%{opacity:0;filter:blur(3px);transform:translateY(-6px)}}@keyframes k9q0sG_exit-up{to{opacity:0;filter:blur(3px);transform:translateY(-6px)}}@keyframes k9q0sG_exit-down{to{opacity:0;filter:blur(3px);transform:translateY(6px)}}@media (prefers-reduced-motion:reduce){.k9q0sG_enterUp,.k9q0sG_enterDown{animation:none}.k9q0sG_exitUp,.k9q0sG_exitDown{animation-duration:1ms}}.k9q0sG_marker{translate:0 calc(var(--toc-active,0) * (1lh + 4px) + (1lh - 8px) / 2);transition:translate .45s cubic-bezier(.22,1,.36,1)}.k9q0sG_entry{transition:padding-left .45s cubic-bezier(.22,1,.36,1)}@media (prefers-reduced-motion:reduce){.k9q0sG_marker,.k9q0sG_entry{transition:none}}
._4QAUFq_spin{animation:32s linear infinite _4QAUFq_colors-empty-spin;position:relative}._4QAUFq_layer{isolation:isolate;position:absolute;inset:0}._4QAUFq_layer circle{transform-box:fill-box;transform-origin:50%;transform:translate(var(--dx), var(--dy));animation:10s infinite _4QAUFq_colors-empty-gather}._4QAUFq_light circle{mix-blend-mode:screen}._4QAUFq_ink circle{mix-blend-mode:multiply}._4QAUFq_light{animation:10s step-end infinite _4QAUFq_colors-empty-light}._4QAUFq_ink{animation:10s step-end infinite _4QAUFq_colors-empty-ink}@keyframes _4QAUFq_colors-empty-spin{to{transform:rotate(360deg)}}@keyframes _4QAUFq_colors-empty-gather{0%{animation-timing-function:cubic-bezier(.34,1.56,.64,1);transform:translate(0)scale(.18)}4%,42%{transform:translate(var(--dx), var(--dy)) scale(1);animation-timing-function:cubic-bezier(.36,0,.66,-.56)}50%{animation-timing-function:cubic-bezier(.34,1.56,.64,1);transform:translate(0)scale(.18)}54%,92%{transform:translate(var(--dx), var(--dy)) scale(1);animation-timing-function:cubic-bezier(.36,0,.66,-.56)}to{transform:translate(0)scale(.18)}}@keyframes _4QAUFq_colors-empty-light{0%{opacity:1}50%,to{opacity:0}}@keyframes _4QAUFq_colors-empty-ink{0%{opacity:0}50%,to{opacity:1}}@media (prefers-reduced-motion:reduce){._4QAUFq_spin,._4QAUFq_light,._4QAUFq_ink,._4QAUFq_layer circle{animation:none}._4QAUFq_ink{opacity:0}}
@keyframes DIkPLa_caretBlink{0%,40%{opacity:1}50%,90%{opacity:0}}.DIkPLa_caret{animation:1.06s ease-in-out infinite DIkPLa_caretBlink}@media (prefers-reduced-motion:reduce){.DIkPLa_caret{animation:none}}
.y3oprG_conversation{flex-shrink:0;position:relative}.y3oprG_screens{overscroll-behavior-x:contain;scrollbar-width:none;width:calc(100% + 40px);padding-inline:20px;position:absolute;top:calc(100% + 16px);left:-20px;overflow-x:auto}.y3oprG_screens::-webkit-scrollbar{display:none}.y3oprG_screensTrack{align-items:flex-start;gap:var(--spacing-12);width:max-content;display:flex}@media (min-width:560px){.y3oprG_screens{width:calc(100% + 128px);padding-inline:64px;left:-64px}}.y3oprG_screen{flex:0 0 160px;width:160px;max-width:none;height:auto}@media (min-width:768px){.y3oprG_screen{flex-basis:190px;width:190px}}@media (min-width:1440px){.y3oprG_screen{flex-basis:210px;width:210px}}.y3oprG_response{grid-template-columns:minmax(0,1fr);min-height:24px;display:grid}.y3oprG_message,.y3oprG_label{grid-area:1/1}.y3oprG_shimmer{background-image:linear-gradient(100deg, var(--color-text-secondary) 40%, hsl(var(--neutral-30)) 50%, var(--color-text-secondary) 60%);color:#0000;background-position:100% 0;background-size:300% 100%;-webkit-background-clip:text;background-clip:text}.y3oprG_dots{white-space:nowrap}
.k8DLgW_row{overflow:hidden}.k8DLgW_track{width:max-content;animation:180s linear infinite k8DLgW_colors-ticker;display:flex}.k8DLgW_reverse{animation-direction:reverse}@keyframes k8DLgW_colors-ticker{0%{transform:translate(0)}to{transform:translate(-50%)}}@media (prefers-reduced-motion:reduce){.k8DLgW_track{animation:none}}
.YCexTG_logos{--logo-gap:20px;column-gap:var(--logo-gap)}.YCexTG_logoSlot{outline-offset:6px;flex-shrink:0;justify-content:center;align-items:center;width:40px;height:40px;display:inline-flex;position:relative}.YCexTG_logoSlot:before{content:"";inset:0 calc(var(--logo-gap) / -2);position:absolute}@media (min-width:768px){.YCexTG_logos{--logo-gap:28.8px}}.YCexTG_logo{transition:opacity .16s ease-out;display:flex}.YCexTG_appName{white-space:nowrap;text-align:center;pointer-events:none;opacity:0;filter:blur(2px);position:absolute;top:calc(100% + 8px);left:50%;transform:translate(-50%)}.YCexTG_logos:has([data-active]) .YCexTG_logoSlot:not([data-active]) .YCexTG_logo{opacity:.5}@media (prefers-reduced-motion:reduce){.YCexTG_logo{transition:none}}
._46enyW_marquee{animation:48s linear infinite paused _46enyW_marquee}._46enyW_running{animation-play-state:running}@keyframes _46enyW_marquee{to{transform:translate(-50%)}}._46enyW_fadeOut{-webkit-mask-image:linear-gradient(#000 45%,#0000 95%);mask-image:linear-gradient(#000 45%,#0000 95%)}@media (prefers-reduced-motion:reduce){._46enyW_marquee{animation:none}._46enyW_reducedMotion,._46enyW_reducedMotion *{transition:none!important}}

</style><style data-inlined="/mobbin-marketing-pages/_next/static/immutable/chunks/0felc1jm6s8ca.css">
@layer properties{@supports (((-webkit-hyphens:none)) and (not (margin-trim:inline))) or ((-moz-orient:inline) and (not (color:rgb(from red r g b)))){*,:before,:after,::backdrop{--tw-content:"";--tw-shadow:0 0 #0000;--tw-shadow-color:initial;--tw-shadow-alpha:100%;--tw-inset-shadow:0 0 #0000;--tw-inset-shadow-color:initial;--tw-inset-shadow-alpha:100%;--tw-ring-color:initial;--tw-ring-shadow:0 0 #0000;--tw-inset-ring-color:initial;--tw-inset-ring-shadow:0 0 #0000;--tw-ring-inset:initial;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-offset-shadow:0 0 #0000;--tw-translate-x:0;--tw-translate-y:0;--tw-translate-z:0;--tw-scale-x:1;--tw-scale-y:1;--tw-scale-z:1;--tw-rotate-x:initial;--tw-rotate-y:initial;--tw-rotate-z:initial;--tw-skew-x:initial;--tw-skew-y:initial;--tw-scroll-snap-strictness:proximity;--tw-border-style:solid;--tw-gradient-position:initial;--tw-gradient-from:#0000;--tw-gradient-via:#0000;--tw-gradient-to:#0000;--tw-gradient-stops:initial;--tw-gradient-via-stops:initial;--tw-gradient-from-position:0%;--tw-gradient-via-position:50%;--tw-gradient-to-position:100%;--tw-leading:initial;--tw-font-weight:initial;--tw-tracking:initial;--tw-ordinal:initial;--tw-slashed-zero:initial;--tw-numeric-figure:initial;--tw-numeric-spacing:initial;--tw-numeric-fraction:initial;--tw-outline-style:solid;--tw-blur:initial;--tw-brightness:initial;--tw-contrast:initial;--tw-grayscale:initial;--tw-hue-rotate:initial;--tw-invert:initial;--tw-opacity:initial;--tw-saturate:initial;--tw-sepia:initial;--tw-drop-shadow:initial;--tw-drop-shadow-color:initial;--tw-drop-shadow-alpha:100%;--tw-drop-shadow-size:initial;--tw-backdrop-blur:initial;--tw-backdrop-brightness:initial;--tw-backdrop-contrast:initial;--tw-backdrop-grayscale:initial;--tw-backdrop-hue-rotate:initial;--tw-backdrop-invert:initial;--tw-backdrop-opacity:initial;--tw-backdrop-saturate:initial;--tw-backdrop-sepia:initial;--tw-duration:initial;--tw-ease:initial}}}@layer theme{:root,:host{--ease-out:cubic-bezier(0, 0, .2, 1);--ease-in-out:cubic-bezier(.4, 0, .2, 1);--aspect-video:16 / 9;--default-transition-duration:.15s;--default-transition-timing-function:cubic-bezier(.4, 0, .2, 1);--default-font-family:var(--font-saans,ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);--default-font-feature-settings:"dlig" on, "ss07" on, "calt" off;--breakpoint-min-768:768px;--breakpoint-min-1728:1728px;--breakpoint-min-1920:1920px;--font-sans:var(--font-saans,ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);--font-serif:"Recital", ui-serif, "Iowan Old Style", Georgia, "Times New Roman", serif;--color-text-secondary:hsl(var(--text-secondary));--color-background-primary:hsl(var(--background-primary));--color-background-inverse:hsl(var(--background-inverse));--color-border-secondary:hsl(var(--border-secondary));--spacing-12:12px;--spacing-16:16px;--shadow-logo-inset:var(--shadow-logo-inset-value);--shadow-dropdown:var(--shadow-dropdown-value);--spacing-section:var(--mk-section)}}@layer base{*,:after,:before,::backdrop{box-sizing:border-box;border:0 solid;margin:0;padding:0}::file-selector-button{box-sizing:border-box;border:0 solid;margin:0;padding:0}html,:host{-webkit-text-size-adjust:100%;tab-size:4;line-height:1.5;font-family:var(--default-font-family,-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji");font-feature-settings:var(--default-font-feature-settings,normal);font-variation-settings:var(--default-font-variation-settings,normal);-webkit-tap-highlight-color:transparent}hr{height:0;color:inherit;border-top-width:1px}abbr:where([title]){-webkit-text-decoration:underline dotted;text-decoration:underline dotted}h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;text-decoration:inherit}b,strong{font-weight:bolder}code,kbd,samp,pre{font-family:var(--default-mono-font-family,ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);font-feature-settings:var(--default-mono-font-feature-settings,normal);font-variation-settings:var(--default-mono-font-variation-settings,normal);font-size:1em}small{font-size:80%}sub,sup{vertical-align:baseline;font-size:75%;line-height:0;position:relative}sub{bottom:-.25em}sup{top:-.5em}table{text-indent:0;border-color:inherit;border-collapse:collapse}:-moz-focusring:where(:not(iframe)){outline:auto}progress{vertical-align:baseline}summary{display:list-item}ol,ul,menu{list-style:none}img,svg,video,canvas,audio,iframe,embed,object{vertical-align:middle;display:block}img,video{max-width:100%;height:auto}button,input,select,optgroup,textarea{font:inherit;font-feature-settings:inherit;font-variation-settings:inherit;letter-spacing:inherit;color:inherit;opacity:1;background-color:#0000;border-radius:0}::file-selector-button{font:inherit;font-feature-settings:inherit;font-variation-settings:inherit;letter-spacing:inherit;color:inherit;opacity:1;background-color:#0000;border-radius:0}:where(select:is([multiple],[size])) optgroup{font-weight:bolder}:where(select:is([multiple],[size])) optgroup option{padding-inline-start:20px}::file-selector-button{margin-inline-end:4px}::placeholder{opacity:1}@supports (not ((-webkit-appearance:-apple-pay-button))) or (contain-intrinsic-size:1px){::placeholder{color:currentColor}@supports (color:color-mix(in lab, red, red)){::placeholder{color:color-mix(in oklab, currentcolor 50%, transparent)}}}textarea{resize:vertical}::-webkit-search-decoration{-webkit-appearance:none}::-webkit-date-and-time-value{min-height:1lh;text-align:inherit}::-webkit-datetime-edit{display:inline-flex}::-webkit-datetime-edit-fields-wrapper{padding:0}::-webkit-datetime-edit{padding-block:0}::-webkit-datetime-edit-year-field{padding-block:0}::-webkit-datetime-edit-month-field{padding-block:0}::-webkit-datetime-edit-day-field{padding-block:0}::-webkit-datetime-edit-hour-field{padding-block:0}::-webkit-datetime-edit-minute-field{padding-block:0}::-webkit-datetime-edit-second-field{padding-block:0}::-webkit-datetime-edit-millisecond-field{padding-block:0}::-webkit-datetime-edit-meridiem-field{padding-block:0}::-webkit-calendar-picker-indicator{line-height:1}:-moz-ui-invalid{box-shadow:none}button,input:where([type=button],[type=reset],[type=submit]){appearance:button}::file-selector-button{appearance:button}::-webkit-inner-spin-button{height:auto}::-webkit-outer-spin-button{height:auto}[hidden]:where(:not([hidden=until-found])){display:none!important}:root{--neutral-0:0 0% 100%;--neutral-5:0 0% 96%;--neutral-10:0 0% 93%;--neutral-20:0 0% 86%;--neutral-30:0 0% 76%;--neutral-40:0 0% 68%;--neutral-50:0 0% 53%;--neutral-60:0 0% 44%;--neutral-70:0 0% 36%;--neutral-80:0 0% 25%;--neutral-90:0 0% 15%;--neutral-95:0 0% 12%;--neutral-100:0 0% 8%;--opacity-black-100:0 0% 15% / 100%;--opacity-black-96:0 0% 15% / 96%;--opacity-black-88:0 0% 15% / 88%;--opacity-black-64:0 0% 15% / 64%;--opacity-black-48:0 0% 15% / 48%;--opacity-black-32:0 0% 15% / 32%;--opacity-black-24:0 0% 25% / 24%;--opacity-black-16:0 0% 25% / 16%;--opacity-black-12:0 0% 25% / 12%;--opacity-black-10:0 0% 25% / 10%;--opacity-black-8:0 0% 25% / 8%;--opacity-black-6:0 0% 25% / 6%;--opacity-black-4:0 0% 25% / 4%;--opacity-gray-100:0 0% 93% / 100%;--opacity-gray-96:0 0% 93% / 96%;--opacity-gray-88:0 0% 93% / 88%;--opacity-gray-64:0 0% 93% / 64%;--opacity-gray-48:0 0% 93% / 48%;--opacity-gray-32:0 0% 93% / 32%;--opacity-gray-24:0 0% 93% / 24%;--opacity-gray-16:0 0% 93% / 16%;--opacity-gray-12:0 0% 93% / 12%;--opacity-gray-10:0 0% 93% / 10%;--opacity-gray-8:0 0% 93% / 8%;--opacity-gray-6:0 0% 93% / 6%;--opacity-gray-4:0 0% 93% / 4%;--opacity-white-100:0 0% 100% / 100%;--opacity-white-96:0 0% 100% / 96%;--opacity-white-88:0 0% 100% / 88%;--opacity-white-64:0 0% 100% / 64%;--opacity-white-48:0 0% 100% / 48%;--opacity-white-32:0 0% 100% / 32%;--opacity-white-24:0 0% 100% / 24%;--opacity-white-16:0 0% 100% / 16%;--opacity-white-12:0 0% 100% / 12%;--opacity-white-10:0 0% 100% / 10%;--opacity-white-8:0 0% 100% / 8%;--opacity-white-6:0 0% 100% / 6%;--opacity-white-4:0 0% 100% / 4%;--red-5:16 100% 96%;--red-10:17 100% 92%;--red-20:18 100% 85%;--red-30:18 100% 74%;--red-40:18 100% 65%;--red-50:18 100% 52%;--red-60:18 100% 44%;--red-70:12 96% 41%;--red-80:9 100% 34%;--red-90:8 100% 21%;--red-95:8 100% 17%;--yellow-5:53 100% 88%;--yellow-10:47 100% 83%;--yellow-20:49 100% 66%;--yellow-30:48 100% 50%;--yellow-40:46 100% 46%;--yellow-50:42 100% 39%;--yellow-60:36 100% 33%;--yellow-70:34 100% 27%;--yellow-80:30 100% 20%;--yellow-90:24 100% 12%;--yellow-95:21 100% 10%;--green-5:97 100% 94%;--green-10:94 89% 82%;--green-20:94 92% 72%;--green-30:94 78% 61%;--green-40:95 68% 52%;--green-50:96 83% 41%;--green-60:103 79% 35%;--green-70:107 88% 26%;--green-80:113 100% 18%;--green-90:120 100% 13%;--green-95:120 100% 9%;--blue-5:205 100% 96%;--blue-10:206 100% 92%;--blue-20:206 100% 84%;--blue-30:206 100% 74%;--blue-40:206 100% 65%;--blue-50:208 100% 53%;--blue-60:212 100% 50%;--blue-70:216 100% 50%;--blue-80:222 100% 47%;--blue-90:226 100% 35%;--blue-95:227 100% 29%;--purple-5:279 100% 97%;--purple-10:279 100% 94%;--purple-20:280 100% 87%;--purple-30:280 100% 79%;--purple-40:280 97% 72%;--purple-50:280 62% 56%;--purple-60:280 56% 49%;--purple-70:275 69% 49%;--purple-80:275 81% 41%;--purple-90:275 100% 30%;--purple-95:275 100% 24%;--glass-text-primary:var(--neutral-0);--glass-text-secondary:var(--neutral-40);--glass-text-tertiary:var(--neutral-50);--glass-text-inverse:var(--neutral-100);--glass-text-disabled:var(--opacity-gray-48);--glass-text-on-disabled:var(--opacity-gray-64);--glass-text-negative:var(--red-50);--glass-background-disabled:var(--opacity-gray-8);--glass-background-primary:var(--opacity-black-88);--glass-background-primary-hover:var(--opacity-gray-8);--glass-background-secondary:var(--opacity-gray-8);--glass-background-secondary-hover:var(--opacity-gray-16);--glass-background-tertiary:var(--opacity-gray-16);--glass-background-tertiary-hover:var(--opacity-gray-24);--glass-background-quaternary:var(--opacity-gray-24);--glass-background-inverse:var(--opacity-white-96);--glass-background-inverse-hover:var(--opacity-white-88);--glass-background-primary-inverse:var(--opacity-black-48);--glass-background-primary-inverse-hover:var(--opacity-black-64);--glass-background-unique-badge:0 0% 45% / 56%;--glass-background-unique-cell-button:0 0% 46% / 48%;--glass-background-unique-cell-button-hover:0 0% 46% / 56%;--glass-background-unique-marketing-menu:0 0% 93% / 72%;--glass-divider:var(--opacity-gray-8);--glass-border-disabled:var(--opacity-gray-8);--glass-border-primary:var(--opacity-gray-88);--glass-border-primary-hover:var(--opacity-gray-100);--glass-border-secondary:var(--opacity-gray-8);--glass-border-secondary-hover:var(--opacity-gray-16)}.light{--shadow-value:0 12px 80px #00000029;--shadow-image-inset-value:inset 0 0 0 .5px #0000001a;--shadow-logo-inset-value:inset 0 0 0 .5px #0000001a;--shadow-dropdown-value:0 8px 24px #0000001f;--text-primary:var(--neutral-100);--text-secondary:var(--neutral-60);--text-tertiary:var(--neutral-50);--text-inverse:var(--neutral-0);--text-on-brand:var(--neutral-0);--text-disabled:var(--neutral-40);--text-faded-tertiary:0 0% 0% / 47%;--text-on-disabled:var(--neutral-40);--text-link-primary:var(--blue-70);--text-link-primary-hover:var(--blue-60);--text-link-secondary:var(--neutral-100);--text-link-secondary-hover:var(--neutral-90);--text-positive:var(--green-70);--text-on-positive:var(--neutral-0);--text-warning:var(--yellow-70);--text-on-warning:var(--neutral-0);--text-negative:var(--red-70);--text-on-negative-primary:var(--neutral-0);--text-on-negative-secondary:var(--red-70);--background-disabled:var(--opacity-black-8);--background-modal:var(--neutral-0);--background-overlay:0 0% 0% / 60%;--background-cell-overlay:0 0% 0% / 10%;--background-primary:var(--neutral-0);--background-primary-hover:var(--opacity-black-6);--background-secondary:var(--opacity-black-6);--background-secondary-hover:var(--opacity-black-10);--background-tertiary:var(--opacity-black-8);--background-tertiary-hover:var(--opacity-black-12);--background-quaternary:var(--opacity-black-16);--background-inverse:var(--neutral-100);--background-inverse-hover:var(--neutral-90);--background-brand:var(--blue-70);--background-brand-hover:var(--blue-80);--background-positive:var(--green-60);--background-warning:var(--yellow-60);--background-negative-primary:var(--red-60);--background-negative-primary-hover:var(--red-70);--background-negative-secondary:var(--red-10);--background-negative-secondary-hover:var(--red-20);--background-negative-ghost:0 0% 100% / 0%;--background-negative-ghost-hover:var(--red-10);--divider:var(--opacity-black-6);--border-inverse:var(--neutral-0);--border-brand:var(--blue-70);--border-disabled:var(--opacity-black-8);--border-focus:var(--neutral-100);--border-primary:var(--neutral-100);--border-primary-hover:var(--neutral-90);--border-secondary:var(--opacity-black-8);--border-secondary-hover:var(--opacity-black-16);--border-tertiary:var(--opacity-black-16);--border-tertiary-hover:var(--opacity-black-24);--border-positive:var(--green-60);--border-warning:var(--yellow-60);--border-negative:var(--red-60);--glass-text-unique-on-coachmark:var(--neutral-0);--glass-text-unique-on-tooltip:var(--neutral-0);--glass-background-unique-coachmark:var(--opacity-black-88);--glass-background-unique-tooltip:var(--opacity-black-88);--glass-background-unique-tooltip-shortcut:var(--opacity-white-10)}.dark{--shadow-value:0 12px 80px #00000029;--shadow-image-inset-value:inset 0 0 0 .5px #ffffff29;--shadow-logo-inset-value:inset 0 0 0 .5px #ffffff29;--shadow-dropdown-value:0 8px 24px #0000007a;--text-primary:var(--neutral-0);--text-secondary:var(--neutral-40);--text-tertiary:var(--neutral-50);--text-inverse:var(--neutral-100);--text-on-brand:var(--neutral-0);--text-disabled:var(--neutral-60);--text-faded-tertiary:0 0% 100% / 53%;--text-on-disabled:var(--neutral-60);--text-link-primary:var(--blue-50);--text-link-primary-hover:var(--blue-60);--text-link-secondary:var(--neutral-0);--text-link-secondary-hover:var(--neutral-10);--text-positive:var(--green-40);--text-on-positive:var(--neutral-100);--text-warning:var(--yellow-40);--text-on-warning:var(--neutral-100);--text-negative:var(--red-40);--text-on-negative-primary:var(--neutral-100);--text-on-negative-secondary:var(--red-70);--background-disabled:var(--opacity-white-8);--background-modal:var(--neutral-95);--background-overlay:0 0% 0% / 80%;--background-cell-overlay:0 0% 0% / 10%;--background-primary:var(--neutral-100);--background-primary-hover:var(--opacity-white-6);--background-secondary:var(--opacity-white-6);--background-secondary-hover:var(--opacity-white-10);--background-tertiary:var(--opacity-white-8);--background-tertiary-hover:var(--opacity-white-12);--background-quaternary:var(--opacity-white-16);--background-inverse:var(--neutral-0);--background-inverse-hover:var(--neutral-10);--background-brand:var(--blue-70);--background-brand-hover:var(--blue-60);--background-positive:var(--green-40);--background-warning:var(--yellow-30);--background-negative-primary:var(--red-50);--background-negative-primary-hover:var(--red-60);--background-negative-secondary:var(--red-10);--background-negative-secondary-hover:var(--red-20);--background-negative-ghost:0 0% 100% / 0%;--background-negative-ghost-hover:var(--red-95);--divider:var(--opacity-white-6);--border-inverse:var(--neutral-100);--border-brand:var(--blue-70);--border-disabled:var(--opacity-white-8);--border-focus:var(--neutral-0);--border-primary:var(--neutral-0);--border-primary-hover:var(--neutral-10);--border-secondary:var(--opacity-white-8);--border-secondary-hover:var(--opacity-white-16);--border-tertiary:var(--opacity-white-16);--border-tertiary-hover:var(--opacity-white-24);--border-positive:var(--green-40);--border-warning:var(--yellow-40);--border-negative:var(--red-40);--glass-text-unique-on-coachmark:var(--neutral-100);--glass-text-unique-on-tooltip:var(--neutral-100);--glass-background-unique-coachmark:var(--opacity-white-96);--glass-background-unique-tooltip:var(--opacity-white-96);--glass-background-unique-tooltip-shortcut:var(--opacity-black-10)}:focus{--tw-outline-style:none;outline-style:none}@media (forced-colors:active){:focus{outline-offset:2px;outline:2px solid #0000}}*{-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}html,button,select,input,textarea,code,::placeholder,[type=button]{font-family:var(--font-saans,ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-feature-settings:"dlig" on, "ss07" on, "calt" off;appearance:none}:where([data-blog-page],#page-floating-chrome) :is(button,select,input,textarea,[type=button]){font-feature-settings:inherit}html{text-decoration-skip-ink:auto}img{color:#0000}input:disabled{opacity:1}svg{-webkit-transform:translate(0)}button:not(:disabled),[role=button]:not(:disabled){cursor:pointer}:root{background-color:var(--color-overscroll-canvas,var(--color-background-primary))}@media (prefers-reduced-motion:no-preference){:root{scroll-behavior:smooth}}:root:after{content:"";background:linear-gradient(var(--color-background-primary) 49.99%, var(--color-background-inverse) 50%);z-index:-1;pointer-events:none;position:fixed;inset:0}h1,h2,h3,h4,h5,h6{text-wrap:pretty}}@layer components{.customer-story-avatar{-webkit-mask-source-type:luminance;-webkit-mask-source-type:luminance;-webkit-mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'%3E%3Crect width='48' height='48' fill='white'/%3E%3Crect x='34.667' y='34.667' width='21.333' height='21.333' rx='6' fill='black'/%3E%3C/svg%3E");mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'%3E%3Crect width='48' height='48' fill='white'/%3E%3Crect x='34.667' y='34.667' width='21.333' height='21.333' rx='6' fill='black'/%3E%3C/svg%3E");-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-source-type:luminance;mask-mode:luminance}}@layer utilities{.\\@container{container-type:inline-size}.screen-inset-border:after{pointer-events:none;border-radius:var(--border-radius);content:var(--tw-content);--tw-shadow:var(--shadow-image-inset-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow);position:absolute;inset:0}.pointer-events-auto{pointer-events:auto}.pointer-events-none{pointer-events:none}.collapse{visibility:collapse}.invisible{visibility:hidden}.visible{visibility:visible}.overlay{background-color:hsl(var(--background-overlay));position:fixed;inset:0}.overlay[data-state=open]{animation:enter var(--tw-in-duration,.1s) var(--tw-in-easing,ease-out)}.overlay[data-state=closed]{animation:exit var(--tw-out-duration,.1s) var(--tw-out-easing,ease-out)}.overlay{--tw-in-duration:.15s;--tw-out-duration:.15s;--tw-enter-opacity:0;--tw-exit-opacity:0}.sr-only{clip-path:inset(50%);white-space:nowrap;border-width:0;width:1px;height:1px;margin:-1px;padding:0;position:absolute;overflow:hidden}.absolute{position:absolute}.fixed{position:fixed}.relative{position:relative}.static{position:static}.sticky{position:sticky}.-inset-\\[2px\\]{inset:-2px}.inset-0{inset:0}.-inset-x-20{inset-inline:-20px}.inset-x-0{inset-inline:0}.inset-x-12{inset-inline:12px}.inset-x-\\[10\\%\\]{inset-inline:10%}.inset-y-0{inset-block:0}.-top-4{top:-4px}.-top-28{top:-28px}.-top-80{top:-80px}.top-0{top:0}.top-1\\/2{top:50%}.top-4{top:4px}.top-20{top:20px}.top-24{top:24px}.top-32{top:32px}.top-40{top:40px}.top-\\[10px\\]{top:10px}.top-\\[12\\%\\]{top:12%}.top-\\[13px\\]{top:13px}.top-\\[18px\\]{top:18px}.top-\\[37px\\]{top:37px}.top-\\[180px\\]{top:180px}.top-\\[calc\\(100\\%\\+16px\\)\\]{top:calc(100% + 16px)}.top-\\[calc\\(100\\%-12px\\)\\]{top:calc(100% - 12px)}.top-full{top:100%}.top-px{top:1px}.-right-4{right:-4px}.-right-\\[5\\.333px\\]{right:-5.333px}.right-0{right:0}.right-12{right:12px}.right-16{right:16px}.right-20{right:20px}.right-24{right:24px}.right-40{right:40px}.right-\\[-70px\\]{right:-70px}.-bottom-4{bottom:-4px}.-bottom-12{bottom:-12px}.-bottom-20{bottom:-20px}.-bottom-\\[5\\.333px\\]{bottom:-5.333px}.-bottom-\\[100lvh\\]{bottom:-100lvh}.bottom-0{bottom:0}.bottom-16{bottom:16px}.bottom-20{bottom:20px}.bottom-24{bottom:24px}.bottom-32{bottom:32px}.bottom-\\[-47px\\]{bottom:-47px}.bottom-\\[-106px\\]{bottom:-106px}.bottom-\\[calc\\(100\\%\\+8px\\)\\]{bottom:calc(100% + 8px)}.-left-20{left:-20px}.-left-28{left:-28px}.-left-\\[9999px\\]{left:-9999px}.left-\\(--label-w\\){left:var(--label-w)}.left-0{left:0}.left-1\\/2{left:50%}.left-4{left:4px}.left-16{left:16px}.left-20{left:20px}.left-24{left:24px}.left-40{left:40px}.left-56{left:56px}.left-\\[8\\%\\]{left:8%}.left-\\[18px\\]{left:18px}.left-\\[71px\\]{left:71px}.left-\\[calc\\(50\\%-80px\\)\\]{left:calc(50% - 80px)}.left-px{left:1px}.isolate{isolation:isolate}.-z-10{z-index:calc(10 * -1)}.-z-20{z-index:calc(20 * -1)}.z-0{z-index:0}.z-10{z-index:10}.z-40{z-index:40}.z-50{z-index:50}.z-\\[1\\]{z-index:1}.z-\\[2\\]{z-index:2}.z-\\[3\\]{z-index:3}.z-\\[9990\\]{z-index:9990}.z-\\[9998\\]{z-index:9998}.z-\\[9999\\]{z-index:9999}.z-\\[10000\\]{z-index:10000}.order-2{order:2}.order-3{order:3}.order-4{order:4}.order-5{order:5}.order-6{order:6}.order-last{order:9999}.col-6{grid-column:6}.col-\\[1\\/span_3\\]{grid-column:1/span 3}.col-\\[2\\/span_5\\]{grid-column:2/span 5}.col-\\[4\\/span_2\\]{grid-column:4/span 2}.col-\\[4\\/span_3\\]{grid-column:4/span 3}.col-span-1{grid-column:span 1/span 1}.col-span-2{grid-column:span 2/span 2}.col-span-3{grid-column:span 3/span 3}.col-span-4{grid-column:span 4/span 4}.col-span-5{grid-column:span 5/span 5}.col-span-6{grid-column:span 6/span 6}.col-span-8{grid-column:span 8/span 8}.col-span-10{grid-column:span 10/span 10}.col-span-12{grid-column:span 12/span 12}.col-span-14{grid-column:span 14/span 14}.col-span-full{grid-column:1/-1}.col-start-1{grid-column-start:1}.col-start-2{grid-column-start:2}.col-start-3{grid-column-start:3}.col-start-4{grid-column-start:4}.col-start-6{grid-column-start:6}.col-start-12{grid-column-start:12}.row-1{grid-row:1}.row-2{grid-row:2}.row-\\[2\\/span_2\\]{grid-row:2/span 2}.row-\\[start\\/span_n\\]{grid-row:start/span n}.row-span-2{grid-row:span 2/span 2}.row-start-1{grid-row-start:1}.row-start-2{grid-row-start:2}.row-start-3{grid-row-start:3}.row-start-4{grid-row-start:4}.row-start-5{grid-row-start:5}.container{width:100%}@media (min-width:720px){.container{max-width:720px}}@media (min-width:768px){.container{max-width:768px}}@media (min-width:840px){.container{max-width:840px}}@media (min-width:1024px){.container{max-width:1024px}}@media (min-width:1200px){.container{max-width:1200px}}@media (min-width:1280px){.container{max-width:1280px}}@media (min-width:1440px){.container{max-width:1440px}}@media (min-width:1536px){.container{max-width:1536px}}@media (min-width:1728px){.container{max-width:1728px}}@media (min-width:1920px){.container{max-width:1920px}}.-m-8{margin:-8px}.m-auto{margin:auto}.-mx-4{margin-inline:-4px}.-mx-8{margin-inline:-8px}.-mx-12{margin-inline:-12px}.-mx-16{margin-inline:-16px}.-mx-20{margin-inline:-20px}.-mx-24{margin-inline:-24px}.-mx-32{margin-inline:-32px}.mx-\\[-1px\\]{margin-inline:-1px}.mx-auto{margin-inline:auto}.-my-4{margin-block:-4px}.mt-0{margin-top:0}.mt-4{margin-top:4px}.mt-8{margin-top:8px}.mt-12{margin-top:12px}.mt-16{margin-top:16px}.mt-24{margin-top:24px}.mt-32{margin-top:32px}.mt-40{margin-top:40px}.mt-48{margin-top:48px}.mt-64{margin-top:64px}.mt-\\[10\\%\\]{margin-top:10%}.mt-\\[26px\\]{margin-top:26px}.mt-\\[120px\\]{margin-top:120px}.mt-\\[144px\\]{margin-top:144px}.mt-\\[152px\\]{margin-top:152px}.mt-\\[160px\\]{margin-top:160px}.mt-\\[calc\\(var\\(--spacing-section\\)\\*2\\)\\]{margin-top:calc(var(--spacing-section) * 2)}.-mb-24{margin-bottom:-24px}.-mb-32{margin-bottom:-32px}.mb-16{margin-bottom:16px}.mb-\\[-32px\\]{margin-bottom:-32px}.-ml-8{margin-left:-8px}.ml-\\(--label-w\\){margin-left:var(--label-w)}.scrollbar-none::-webkit-scrollbar{display:none}.line-clamp-2{-webkit-line-clamp:2;-webkit-box-orient:vertical;display:-webkit-box;overflow:hidden}.line-clamp-3{-webkit-line-clamp:3;-webkit-box-orient:vertical;display:-webkit-box;overflow:hidden}.block{display:block}.contents{display:contents}.flex{display:flex}.grid{display:grid}.hidden{display:none}.inline{display:inline}.inline-block{display:inline-block}.inline-flex{display:inline-flex}.inline-grid{display:inline-grid}.table{display:table}.aspect-\\[1\\.1\\]{aspect-ratio:1.1}.aspect-\\[1\\.77\\]{aspect-ratio:1.77}.aspect-\\[2\\/1\\]{aspect-ratio:2}.aspect-\\[4\\/3\\]{aspect-ratio:4/3}.aspect-\\[4\\/5\\]{aspect-ratio:4/5}.aspect-\\[5\\/6\\]{aspect-ratio:5/6}.aspect-\\[9\\/14\\]{aspect-ratio:9/14}.aspect-\\[16\\/10\\]{aspect-ratio:16/10}.aspect-\\[207\\/448\\.7633972167969\\]{aspect-ratio:207/448.763}.aspect-\\[360\\/780\\]{aspect-ratio:360/780}.aspect-\\[368\\/230\\]{aspect-ratio:368/230}.aspect-\\[393\\/852\\]{aspect-ratio:393/852}.aspect-\\[407\\/504\\]{aspect-ratio:407/504}.aspect-\\[460\\/376\\]{aspect-ratio:460/376}.aspect-\\[600\\/375\\]{aspect-ratio:600/375}.aspect-\\[960\\/600\\]{aspect-ratio:960/600}.aspect-\\[1261\\/720\\]{aspect-ratio:1261/720}.aspect-\\[2880\\/1728\\]{aspect-ratio:2880/1728}.aspect-square{aspect-ratio:1}.aspect-video{aspect-ratio:var(--aspect-video)}.size-0{width:0;height:0}.size-8{width:8px;height:8px}.size-12{width:12px;height:12px}.size-16{width:16px;height:16px}.size-20{width:20px;height:20px}.size-24{width:24px;height:24px}.size-28{width:28px;height:28px}.size-32{width:32px;height:32px}.size-36{width:36px;height:36px}.size-40{width:40px;height:40px}.size-44{width:44px;height:44px}.size-48{width:48px;height:48px}.size-56{width:56px;height:56px}.size-64{width:64px;height:64px}.size-80{width:80px;height:80px}.size-\\[15px\\]{width:15px;height:15px}.size-\\[16px\\]{width:16px;height:16px}.size-\\[17cqw\\]{width:17cqw;height:17cqw}.size-\\[42px\\]{width:42px;height:42px}.size-\\[63px\\]{width:63px;height:63px}.size-\\[88px\\]{width:88px;height:88px}.size-\\[96px\\]{width:96px;height:96px}.size-\\[120px\\]{width:120px;height:120px}.size-full{width:100%;height:100%}.size-px{width:1px;height:1px}.h-\\(--blog-nav-height\\){height:var(--blog-nav-height)}.h-0{height:0}.h-4{height:4px}.h-8{height:8px}.h-12{height:12px}.h-16{height:16px}.h-20{height:20px}.h-24{height:24px}.h-28{height:28px}.h-32{height:32px}.h-36{height:36px}.h-40{height:40px}.h-44{height:44px}.h-48{height:48px}.h-56{height:56px}.h-64{height:64px}.h-80{height:80px}.h-\\[2px\\]{height:2px}.h-\\[3px\\]{height:3px}.h-\\[5\\.209px\\]{height:5.209px}.h-\\[10px\\]{height:10px}.h-\\[13px\\]{height:13px}.h-\\[20px\\]{height:20px}.h-\\[23cqw\\]{height:23cqw}.h-\\[26px\\]{height:26px}.h-\\[34px\\]{height:34px}.h-\\[66px\\]{height:66px}.h-\\[80vh\\]{height:80vh}.h-\\[88\\%\\]{height:88%}.h-\\[96px\\]{height:96px}.h-\\[100px\\]{height:100px}.h-\\[106\\.2px\\]{height:106.2px}.h-\\[150px\\]{height:150px}.h-\\[180px\\]{height:180px}.h-\\[181px\\]{height:181px}.h-\\[200px\\]{height:200px}.h-\\[240px\\]{height:240px}.h-\\[260px\\]{height:260px}.h-\\[280px\\]{height:280px}.h-\\[308px\\]{height:308px}.h-\\[318\\.4px\\]{height:318.4px}.h-\\[347px\\]{height:347px}.h-\\[378px\\]{height:378px}.h-\\[400px\\]{height:400px}.h-\\[2084px\\]{height:2084px}.h-\\[calc\\(80vh-80px\\)\\]{height:calc(80vh - 80px)}.h-auto{height:auto}.h-dvh{height:100dvh}.h-full{height:100%}.h-px{height:1px}.max-h-0{max-height:0}.max-h-\\[720px\\]{max-height:720px}.max-h-\\[800px\\]{max-height:800px}.max-h-full{max-height:100%}.min-h-0{min-height:0}.min-h-\\[22px\\]{min-height:22px}.min-h-\\[36px\\]{min-height:36px}.min-h-\\[64px\\]{min-height:64px}.min-h-\\[320px\\]{min-height:320px}.min-h-\\[360px\\]{min-height:360px}.min-h-\\[560px\\]{min-height:560px}.min-h-\\[640px\\]{min-height:640px}.min-h-\\[max\\(560px\\,calc\\(100svh-var\\(--blog-nav-height\\)\\)\\)\\]{min-height:max(560px, calc(100svh - var(--blog-nav-height)))}.min-h-\\[max\\(560px\\,calc\\(100svh-var\\(--blog-nav-height\\)-80px\\)\\)\\]{min-height:max(560px, calc(100svh - var(--blog-nav-height) - 80px))}.min-h-\\[max\\(720px\\,100vh\\)\\]{min-height:max(720px,100vh)}.min-h-\\[min\\(720px\\,calc\\(100svh-80px\\)\\)\\]{min-height:min(720px,100svh - 80px)}.min-h-full{min-height:100%}.w-\\(--label-w\\){width:var(--label-w)}.w-\\(--problem-card-mobile-width\\){width:var(--problem-card-mobile-width)}.w-0{width:0}.w-1\\/2{width:50%}.w-8{width:8px}.w-16{width:16px}.w-20{width:20px}.w-24{width:24px}.w-28{width:28px}.w-40{width:40px}.w-44{width:44px}.w-\\[2px\\]{width:2px}.w-\\[3px\\]{width:3px}.w-\\[11\\.314px\\]{width:11.314px}.w-\\[20px\\]{width:20px}.w-\\[33\\.333px\\]{width:33.333px}.w-\\[34\\%\\]{width:34%}.w-\\[38px\\]{width:38px}.w-\\[43px\\]{width:43px}.w-\\[64\\%\\]{width:64%}.w-\\[72px\\]{width:72px}.w-\\[74\\%\\]{width:74%}.w-\\[83\\%\\]{width:83%}.w-\\[85\\%\\]{width:85%}.w-\\[87\\%\\]{width:87%}.w-\\[88px\\]{width:88px}.w-\\[94\\%\\]{width:94%}.w-\\[96px\\]{width:96px}.w-\\[108px\\]{width:108px}.w-\\[110\\%\\]{width:110%}.w-\\[110px\\]{width:110px}.w-\\[118px\\]{width:118px}.w-\\[141\\.6px\\]{width:141.6px}.w-\\[158px\\]{width:158px}.w-\\[160px\\]{width:160px}.w-\\[165px\\]{width:165px}.w-\\[180px\\]{width:180px}.w-\\[220px\\]{width:220px}.w-\\[238\\.8px\\]{width:238.8px}.w-\\[281px\\]{width:281px}.w-\\[319px\\]{width:319px}.w-\\[320px\\]{width:320px}.w-\\[calc\\(100\\%-32px\\)\\]{width:calc(100% - 32px)}.w-\\[calc\\(150\\%\\+30px\\)\\]{width:calc(150% + 30px)}.w-\\[max\\(100\\%\\,720px\\,100vh\\)\\]{width:max(100%,720px,100vh)}.w-\\[min\\(100\\%\\,432px\\)\\]{width:min(100%,432px)}.w-auto{width:auto}.w-fit{width:fit-content}.w-full{width:100%}.w-full\\!{width:100%!important}.w-max{width:max-content}.w-px{width:1px}.w-screen{width:100vw}.max-w-\\(--breakpoint-min-1728\\){max-width:var(--breakpoint-min-1728)}.max-w-\\(--breakpoint-min-1920\\){max-width:var(--breakpoint-min-1920)}.max-w-\\[42ch\\]{max-width:42ch}.max-w-\\[164px\\]{max-width:164px}.max-w-\\[220px\\]{max-width:220px}.max-w-\\[300px\\]{max-width:300px}.max-w-\\[320px\\]{max-width:320px}.max-w-\\[325px\\]{max-width:325px}.max-w-\\[340px\\]{max-width:340px}.max-w-\\[344px\\]{max-width:344px}.max-w-\\[360px\\]{max-width:360px}.max-w-\\[400px\\]{max-width:400px}.max-w-\\[420px\\]{max-width:420px}.max-w-\\[460px\\]{max-width:460px}.max-w-\\[480px\\]{max-width:480px}.max-w-\\[489px\\]{max-width:489px}.max-w-\\[560px\\]{max-width:560px}.max-w-\\[565px\\]{max-width:565px}.max-w-\\[600px\\]{max-width:600px}.max-w-\\[620px\\]{max-width:620px}.max-w-\\[640px\\]{max-width:640px}.max-w-\\[768px\\]{max-width:768px}.max-w-\\[840px\\]{max-width:840px}.max-w-\\[891px\\]{max-width:891px}.max-w-\\[900px\\]{max-width:900px}.max-w-\\[1099px\\]{max-width:1099px}.max-w-\\[calc\\(50\\%-10px\\)\\]{max-width:calc(50% - 10px)}.max-w-\\[min\\(300px\\,calc\\(100vw-120px\\)\\)\\]{max-width:min(300px,100vw - 120px)}.max-w-full{max-width:100%}.max-w-none{max-width:none}.min-w-0{min-width:0}.min-w-4{min-width:4px}.min-w-\\[1\\.4em\\]{min-width:1.4em}.min-w-\\[140px\\]{min-width:140px}.min-w-\\[320px\\]{min-width:320px}.min-w-\\[640px\\]{min-width:640px}.min-w-\\[820px\\]{min-width:820px}.min-w-full{min-width:100%}.flex-1{flex:1}.flex-none{flex:none}.shrink{flex-shrink:1}.shrink-0{flex-shrink:0}.grow{flex-grow:1}.basis-0{flex-basis:0}.basis-\\[50px\\]{flex-basis:50px}.table-fixed{table-layout:fixed}.border-collapse{border-collapse:collapse}.origin-center{transform-origin:50%}.origin-left{transform-origin:0}.origin-top{transform-origin:top}.-translate-1\\/2{--tw-translate-x:calc(calc(1 / 2 * 100%) * -1);--tw-translate-y:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}.-translate-x-1\\/2{--tw-translate-x:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}.-translate-y-1\\/2{--tw-translate-y:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}.-translate-y-full{--tw-translate-y:-100%;translate:var(--tw-translate-x) var(--tw-translate-y)}.translate-y-0{--tw-translate-y:0px;translate:var(--tw-translate-x) var(--tw-translate-y)}.translate-y-4{--tw-translate-y:4px;translate:var(--tw-translate-x) var(--tw-translate-y)}.scale-50{--tw-scale-x:50%;--tw-scale-y:50%;--tw-scale-z:50%;scale:var(--tw-scale-x) var(--tw-scale-y)}.scale-100{--tw-scale-x:100%;--tw-scale-y:100%;--tw-scale-z:100%;scale:var(--tw-scale-x) var(--tw-scale-y)}.-scale-x-100{--tw-scale-x:calc(100% * -1);scale:var(--tw-scale-x) var(--tw-scale-y)}.scale-\\[0\\.98\\]{scale:.98}.-rotate-90{rotate:-90deg}.rotate-180{rotate:180deg}.transform{transform:var(--tw-rotate-x,) var(--tw-rotate-y,) var(--tw-rotate-z,) var(--tw-skew-x,) var(--tw-skew-y,)}.cursor-grab{cursor:grab}.cursor-not-allowed{cursor:not-allowed}.cursor-pointer{cursor:pointer}.cursor-progress{cursor:progress}.resize{resize:both}.snap-x{scroll-snap-type:x var(--tw-scroll-snap-strictness)}.snap-mandatory{--tw-scroll-snap-strictness:mandatory}.snap-start{scroll-snap-align:start}.scroll-mt-40{scroll-margin-top:40px}.scroll-mt-80{scroll-margin-top:80px}.scroll-mt-120{scroll-margin-top:120px}.scroll-mt-\\[180px\\]{scroll-margin-top:180px}.scroll-px-20{scroll-padding-inline:20px}.scroll-px-32{scroll-padding-inline:32px}.\\[scrollbar-width\\:none\\]{scrollbar-width:none}.\\[scrollbar-width\\:thin\\]{scrollbar-width:thin}.scrollbar-none{scrollbar-width:none}.list-decimal{list-style-type:decimal}.list-disc{list-style-type:disc}.grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-6{grid-template-columns:repeat(6,minmax(0,1fr))}.grid-cols-8{grid-template-columns:repeat(8,minmax(0,1fr))}.grid-cols-\\[32px_1fr\\]{grid-template-columns:32px 1fr}.grid-cols-\\[minmax\\(0\\,3fr\\)_minmax\\(0\\,2\\.6fr\\)_minmax\\(0\\,1\\.6fr\\)_minmax\\(0\\,2\\.6fr\\)_minmax\\(0\\,2fr\\)\\]{grid-template-columns:minmax(0,3fr) minmax(0,2.6fr) minmax(0,1.6fr) minmax(0,2.6fr) minmax(0,2fr)}.grid-cols-\\[repeat\\(6\\,minmax\\(0\\,1fr\\)\\)\\]{grid-template-columns:repeat(6,minmax(0,1fr))}.grid-cols-subgrid{grid-template-columns:subgrid}.grid-rows-6{grid-template-rows:repeat(6,minmax(0,1fr))}.grid-rows-\\[minmax\\(0\\,1fr\\)\\]{grid-template-rows:minmax(0,1fr)}.grid-rows-\\[repeat\\(1\\,fit-content\\(100\\%\\)\\)\\]{grid-template-rows:repeat(1,fit-content(100%))}.grid-rows-subgrid{grid-template-rows:subgrid}.flex-col{flex-direction:column}.flex-row{flex-direction:row}.flex-wrap{flex-wrap:wrap}.place-items-center{place-items:center}.content-center{align-content:center}.content-start{align-content:flex-start}.items-baseline{align-items:baseline}.items-center{align-items:center}.items-end{align-items:flex-end}.items-start{align-items:flex-start}.items-stretch{align-items:stretch}.justify-between{justify-content:space-between}.justify-center{justify-content:center}.justify-end{justify-content:flex-end}.justify-start{justify-content:flex-start}.justify-items-center{justify-items:center}.justify-items-start{justify-items:start}.gap-8{gap:8px}.gap-12{gap:12px}.gap-16{gap:16px}.gap-20{gap:20px}.gap-24{gap:24px}.gap-32{gap:32px}.gap-40{gap:40px}.gap-x-4{column-gap:4px}.gap-x-8{column-gap:8px}.gap-x-12{column-gap:12px}.gap-x-16{column-gap:16px}.gap-x-20{column-gap:20px}.gap-x-24{column-gap:24px}.gap-x-28{column-gap:28px}.gap-x-32{column-gap:32px}.gap-x-36{column-gap:36px}.gap-x-40{column-gap:40px}.gap-x-64{column-gap:64px}.gap-x-\\[5\\%\\]{column-gap:5%}.gap-x-\\[6px\\]{column-gap:6px}.gap-x-\\[10px\\]{column-gap:10px}.gap-y-4{row-gap:4px}.gap-y-8{row-gap:8px}.gap-y-12{row-gap:12px}.gap-y-16{row-gap:16px}.gap-y-20{row-gap:20px}.gap-y-24{row-gap:24px}.gap-y-32{row-gap:32px}.gap-y-40{row-gap:40px}.gap-y-44{row-gap:44px}.gap-y-48{row-gap:48px}.gap-y-64{row-gap:64px}.gap-y-80{row-gap:80px}.gap-y-120{row-gap:120px}.gap-y-\\[2px\\]{row-gap:2px}.gap-y-\\[14px\\]{row-gap:14px}.gap-y-\\[26px\\]{row-gap:26px}.gap-y-\\[120px\\]{row-gap:120px}.gap-y-\\[var\\(--grid-row-gap\\,200px\\)\\]{row-gap:var(--grid-row-gap,200px)}.gap-y-cta-heading{row-gap:var(--mk-cta-heading)}.gap-y-cta-row{row-gap:var(--mk-cta-row)}.gap-y-heading{row-gap:var(--mk-heading)}.gap-y-hero-heading{row-gap:var(--mk-hero-heading)}.gap-y-section{row-gap:var(--mk-section)}.gap-y-section-content{row-gap:var(--mk-section-content)}.self-center{align-self:center}.self-end{align-self:flex-end}.self-start{align-self:flex-start}.self-stretch{align-self:stretch}.justify-self-center{justify-self:center}.justify-self-end{justify-self:flex-end}.truncate{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.overflow-clip{overflow:clip}.overflow-hidden{overflow:hidden}.overflow-visible{overflow:visible}.overflow-x-auto{overflow-x:auto}.overflow-x-clip{overflow-x:clip}.overflow-y-auto{overflow-y:auto}.overscroll-contain{overscroll-behavior:contain}.overscroll-x-contain{overscroll-behavior-x:contain}.mobile-screen-border-radius{--border-radius:12.22% / 5.65%;border-radius:var(--border-radius)}.web-screen-border-radius{--border-radius:8px;border-radius:var(--border-radius)}.rounded-0{border-radius:0}.rounded-4{border-radius:4px}.rounded-6{border-radius:6px}.rounded-8{border-radius:8px}.rounded-12{border-radius:12px}.rounded-16{border-radius:16px}.rounded-20{border-radius:20px}.rounded-24{border-radius:24px}.rounded-32{border-radius:32px}.rounded-40{border-radius:40px}.rounded-\\[2px\\]{border-radius:2px}.rounded-\\[3\\.2px\\]{border-radius:3.2px}.rounded-\\[3\\.333px\\]{border-radius:3.333px}.rounded-\\[3px\\]{border-radius:3px}.rounded-\\[6px\\]{border-radius:6px}.rounded-\\[12\\.4\\%\\/5\\.73\\%\\]{border-radius:12.4%/5.73%}.rounded-\\[27\\.275\\%\\]{border-radius:27.275%}.rounded-\\[30\\%\\]{border-radius:30%}.rounded-\\[inherit\\]{border-radius:inherit}.rounded-card{border-radius:var(--mk-card-radius)}.rounded-full{border-radius:9999px}.rounded-t-16{border-top-left-radius:16px;border-top-right-radius:16px}.rounded-tl-16{border-top-left-radius:16px}.rounded-b-16{border-bottom-right-radius:16px;border-bottom-left-radius:16px}.rounded-b-32{border-bottom-right-radius:32px;border-bottom-left-radius:32px}.rounded-br-8{border-bottom-right-radius:8px}.border{border-style:var(--tw-border-style);border-width:1px}.border-0{border-style:var(--tw-border-style);border-width:0}.border-2{border-style:var(--tw-border-style);border-width:2px}.border-y{border-block-style:var(--tw-border-style);border-block-width:1px}.border-t{border-top-style:var(--tw-border-style);border-top-width:1px}.border-b{border-bottom-style:var(--tw-border-style);border-bottom-width:1px}.border-l-2{border-left-style:var(--tw-border-style);border-left-width:2px}.border-dashed{--tw-border-style:dashed;border-style:dashed}.border-background-primary{border-color:hsl(var(--background-primary))}.border-border-primary{border-color:hsl(var(--border-primary))}.border-border-secondary{border-color:hsl(var(--border-secondary))}.border-border-tertiary{border-color:hsl(var(--border-tertiary))}.border-divider{border-color:hsl(var(--divider))}.border-text-primary{border-color:hsl(var(--text-primary))}.border-transparent{border-color:#0000}.bg-\\(--blog-chart-track\\,\\#F4F4F4\\)\\/60{background-color:var(--blog-chart-track,#f4f4f4)}@supports (color:color-mix(in lab, red, red)){.bg-\\(--blog-chart-track\\,\\#F4F4F4\\)\\/60{background-color:color-mix(in oklab, var(--blog-chart-track,#f4f4f4) 60%, transparent)}}.bg-\\(--blog-page-background\\){background-color:var(--blog-page-background)}.bg-\\(--faq-entry-default-bg\\,hsl\\(var\\(--background-secondary\\)\\)\\){background-color:var(--faq-entry-default-bg,hsl(var(--background-secondary)))}.bg-\\[\\#00dd50\\]{background-color:#00dd50}.bg-\\[\\#ff0000\\]{background-color:red}.bg-\\[\\#ffb700\\]{background-color:#ffb700}.bg-\\[hsl\\(0_0\\%_20\\%\\)\\]{background-color:#333}.bg-\\[hsl\\(0_0\\%_100\\%\\/10\\%\\)\\]{background-color:#ffffff1a}.bg-\\[hsl\\(0_0\\%_100\\%\\/12\\%\\)\\]{background-color:#ffffff1f}.bg-background-brand{background-color:hsl(var(--background-brand))}.bg-background-cell-overlay{background-color:hsl(var(--background-cell-overlay))}.bg-background-disabled{background-color:hsl(var(--background-disabled))}.bg-background-inverse{background-color:hsl(var(--background-inverse))}.bg-background-inverse-hover{background-color:hsl(var(--background-inverse-hover))}.bg-background-inverse\\/20{background-color:hsl(var(--background-inverse))}@supports (color:color-mix(in lab, red, red)){.bg-background-inverse\\/20{background-color:color-mix(in oklab, hsl(var(--background-inverse)) 20%, transparent)}}.bg-background-negative-primary,.bg-background-negative-primary\\/12{background-color:hsl(var(--background-negative-primary))}@supports (color:color-mix(in lab, red, red)){.bg-background-negative-primary\\/12{background-color:color-mix(in oklab, hsl(var(--background-negative-primary)) 12%, transparent)}}.bg-background-negative-secondary{background-color:hsl(var(--background-negative-secondary))}.bg-background-positive{background-color:hsl(var(--background-positive))}.bg-background-primary{background-color:hsl(var(--background-primary))}.bg-background-primary-hover{background-color:hsl(var(--background-primary-hover))}.bg-background-secondary{background-color:hsl(var(--background-secondary))}.bg-background-tertiary{background-color:hsl(var(--background-tertiary))}.bg-background-tertiary-hover{background-color:hsl(var(--background-tertiary-hover))}.bg-background-warning{background-color:hsl(var(--background-warning))}.bg-border-primary{background-color:hsl(var(--border-primary))}.bg-border-secondary{background-color:hsl(var(--border-secondary))}.bg-current{background-color:currentColor}.bg-glass-background-disabled{background-color:hsl(var(--glass-background-disabled))}.bg-glass-background-inverse{background-color:hsl(var(--glass-background-inverse))}.bg-glass-background-inverse-hover{background-color:hsl(var(--glass-background-inverse-hover))}.bg-glass-background-primary{background-color:hsl(var(--glass-background-primary))}.bg-glass-background-primary-inverse{background-color:hsl(var(--glass-background-primary-inverse))}.bg-glass-background-primary-inverse-hover{background-color:hsl(var(--glass-background-primary-inverse-hover))}.bg-glass-background-secondary{background-color:hsl(var(--glass-background-secondary))}.bg-glass-background-secondary-hover{background-color:hsl(var(--glass-background-secondary-hover))}.bg-glass-background-unique-cell-button{background-color:hsl(var(--glass-background-unique-cell-button))}.bg-glass-background-unique-cell-button-hover{background-color:hsl(var(--glass-background-unique-cell-button-hover))}.bg-glass-background-unique-coachmark{background-color:hsl(var(--glass-background-unique-coachmark))}.bg-glass-background-unique-tooltip{background-color:hsl(var(--glass-background-unique-tooltip))}.bg-glass-divider{background-color:hsl(var(--glass-divider))}.bg-text-primary,.bg-text-primary\\/20{background-color:hsl(var(--text-primary))}@supports (color:color-mix(in lab, red, red)){.bg-text-primary\\/20{background-color:color-mix(in oklab, hsl(var(--text-primary)) 20%, transparent)}}.bg-transparent{background-color:#0000}.bg-gradient-to-br{--tw-gradient-position:to bottom right in oklab;background-image:linear-gradient(var(--tw-gradient-stops))}.bg-gradient-to-t{--tw-gradient-position:to top in oklab;background-image:linear-gradient(var(--tw-gradient-stops))}.from-background-inverse-hover{--tw-gradient-from:hsl(var(--background-inverse-hover));--tw-gradient-stops:var(--tw-gradient-via-stops,var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))}.from-background-inverse\\/70{--tw-gradient-from:hsl(var(--background-inverse))}@supports (color:color-mix(in lab, red, red)){.from-background-inverse\\/70{--tw-gradient-from:color-mix(in oklab, hsl(var(--background-inverse)) 70%, transparent)}}.from-background-inverse\\/70{--tw-gradient-stops:var(--tw-gradient-via-stops,var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))}.from-background-primary{--tw-gradient-from:hsl(var(--background-primary));--tw-gradient-stops:var(--tw-gradient-via-stops,var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))}.to-background-inverse{--tw-gradient-to:hsl(var(--background-inverse));--tw-gradient-stops:var(--tw-gradient-via-stops,var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))}.to-transparent{--tw-gradient-to:transparent;--tw-gradient-stops:var(--tw-gradient-via-stops,var(--tw-gradient-position), var(--tw-gradient-from) var(--tw-gradient-from-position), var(--tw-gradient-to) var(--tw-gradient-to-position))}.\\[mask-image\\:linear-gradient\\(to_bottom\\,black_40\\%\\,transparent_92\\%\\)\\]{-webkit-mask-image:linear-gradient(#000 40%,#0000 92%);mask-image:linear-gradient(#000 40%,#0000 92%)}.\\[mask-image\\:linear-gradient\\(to_bottom\\,transparent_0\\,transparent_96px\\,black_280px\\,black_calc\\(100\\%-200px\\)\\,transparent_100\\%\\)\\]{-webkit-mask-image:linear-gradient(#0000 0 96px,#000 280px calc(100% - 200px),#0000 100%);mask-image:linear-gradient(#0000 0 96px,#000 280px calc(100% - 200px),#0000 100%)}.bg-cover{background-size:cover}.bg-center{background-position:50%}.fill-background-primary{fill:hsl(var(--background-primary))}.fill-glass-background-unique-coachmark{fill:hsl(var(--glass-background-unique-coachmark))}.stroke-background-secondary{stroke:hsl(var(--background-secondary))}.stroke-border-secondary{stroke:hsl(var(--border-secondary))}.stroke-border-tertiary{stroke:hsl(var(--border-tertiary))}.stroke-text-primary{stroke:hsl(var(--text-primary))}.object-contain{object-fit:contain}.object-cover{object-fit:cover}.object-fill{object-fit:fill}.object-bottom{object-position:bottom}.p-0{padding:0}.p-4{padding:4px}.p-8{padding:8px}.p-12{padding:12px}.p-16{padding:16px}.p-20{padding:20px}.p-24{padding:24px}.p-32{padding:32px}.p-\\[2px\\]{padding:2px}.p-\\[6px\\]{padding:6px}.px-0{padding-inline:0}.px-4{padding-inline:4px}.px-8{padding-inline:8px}.px-12{padding-inline:12px}.px-16{padding-inline:16px}.px-20{padding-inline:20px}.px-24{padding-inline:24px}.px-32{padding-inline:32px}.px-\\[6px\\]{padding-inline:6px}.px-\\[10px\\]{padding-inline:10px}.px-container-x-padding{padding-inline:var(--container-x-padding)}.py-4{padding-block:4px}.py-8{padding-block:8px}.py-12{padding-block:12px}.py-16{padding-block:16px}.py-20{padding-block:20px}.py-24{padding-block:24px}.py-28{padding-block:28px}.py-40{padding-block:40px}.py-64{padding-block:64px}.py-80{padding-block:80px}.py-\\[2px\\]{padding-block:2px}.py-\\[6px\\]{padding-block:6px}.py-\\[11px\\]{padding-block:11px}.py-\\[14px\\]{padding-block:14px}.py-\\[120px\\]{padding-block:120px}.py-final-cta{padding-block:var(--mk-final-cta)}.py-section{padding-block:var(--mk-section)}.ps-16{padding-inline-start:16px}.ps-24{padding-inline-start:24px}.pe-24{padding-inline-end:24px}.pt-0{padding-top:0}.pt-4{padding-top:4px}.pt-8{padding-top:8px}.pt-12{padding-top:12px}.pt-16{padding-top:16px}.pt-20{padding-top:20px}.pt-24{padding-top:24px}.pt-32{padding-top:32px}.pt-40{padding-top:40px}.pt-48{padding-top:48px}.pt-64{padding-top:64px}.pt-80{padding-top:80px}.pt-120{padding-top:120px}.pt-160{padding-top:160px}.pt-200{padding-top:200px}.pt-\\[2px\\]{padding-top:2px}.pt-\\[13px\\]{padding-top:13px}.pt-\\[14px\\]{padding-top:14px}.pt-\\[34px\\]{padding-top:34px}.pt-\\[96px\\]{padding-top:96px}.pt-\\[120px\\]{padding-top:120px}.pt-hero-heading{padding-top:var(--mk-hero-heading)}.pt-hero-top{padding-top:var(--mk-hero-top)}.pt-px{padding-top:1px}.pt-section{padding-top:var(--mk-section)}.pr-12{padding-right:12px}.pr-16{padding-right:16px}.pr-20{padding-right:20px}.pr-24{padding-right:24px}.pr-36{padding-right:36px}.pr-40{padding-right:40px}.pb-4{padding-bottom:4px}.pb-8{padding-bottom:8px}.pb-12{padding-bottom:12px}.pb-16{padding-bottom:16px}.pb-20{padding-bottom:20px}.pb-24{padding-bottom:24px}.pb-32{padding-bottom:32px}.pb-40{padding-bottom:40px}.pb-80{padding-bottom:80px}.pb-120{padding-bottom:120px}.pb-160{padding-bottom:160px}.pb-200{padding-bottom:200px}.pb-\\[120px\\]{padding-bottom:120px}.pb-\\[240px\\]{padding-bottom:240px}.pb-\\[calc\\(var\\(--mk-hero-bottom\\)-24px\\)\\]{padding-bottom:calc(var(--mk-hero-bottom) - 24px)}.pb-hero-bottom{padding-bottom:var(--mk-hero-bottom)}.pb-px{padding-bottom:1px}.pb-section{padding-bottom:var(--mk-section)}.pl-8{padding-left:8px}.pl-20{padding-left:20px}.pl-24{padding-left:24px}.pl-32{padding-left:32px}.pl-36{padding-left:36px}.pl-40{padding-left:40px}.pl-64{padding-left:64px}.pl-\\[14px\\]{padding-left:14px}.text-center{text-align:center}.text-left{text-align:left}.text-right{text-align:right}.text-start{text-align:start}.align-middle{vertical-align:middle}.align-top{vertical-align:top}.text-blog-body{font-family:var(--font-serif);letter-spacing:0;font-feature-settings:"calt" 0, "dlig" 1;font-size:19.5px;font-weight:400;line-height:26px}.text-blog-caption{font-family:var(--font-serif);letter-spacing:0;font-feature-settings:"calt" 0, "dlig" 1;font-size:16px;font-weight:400;line-height:20px}.font-sans{font-family:var(--font-saans,ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-feature-settings:"dlig" on, "ss07" on, "calt" off}.\\[font-family\\:ui-monospace\\,SFMono-Regular\\,Menlo\\,monospace\\],.font-\\[ui-monospace\\,SFMono-Regular\\,Menlo\\,monospace\\]{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.\\[font-feature-settings\\:\\'dlig\\'_1\\,\\'ss07\\'_1\\,\\'ss08\\'_1\\,\\'calt\\'_0\\]{font-feature-settings:"dlig" 1,"ss07" 1,"ss08" 1,"calt" 0}.\\[font-feature-settings\\:inherit\\]{font-feature-settings:inherit}.text-body{letter-spacing:.2px;font-size:16px;font-weight:456;line-height:22px}.text-body-bold{letter-spacing:.2px;font-size:16px;font-weight:600;line-height:22px}.text-caption{letter-spacing:.2px;font-size:12px;font-weight:456;line-height:16px}.text-caption-bold{letter-spacing:.2px;font-size:12px;font-weight:600;line-height:16px}.text-compact{letter-spacing:.2px;font-size:14px;font-weight:456;line-height:20px}.text-compact-bold{letter-spacing:.2px;font-size:14px;font-weight:600;line-height:20px}.text-feature{letter-spacing:0;font-size:20px;font-weight:440;line-height:26px}.text-feature-bold{letter-spacing:0;font-size:20px;font-weight:600;line-height:26px}.text-showcase{letter-spacing:-.6px;font-size:80px;font-weight:652;line-height:80px}.text-spotlight{letter-spacing:-.6px;font-size:60px;font-weight:652;line-height:60px}.text-title-1{letter-spacing:-.4px;font-size:44px;font-weight:652;line-height:48px}.text-title-2{letter-spacing:0;font-size:32px;font-weight:652;line-height:36px}.text-title-3{letter-spacing:0;font-size:24px;font-weight:652;line-height:30px}.type-card-title{font-size:var(--mk-card-title-size);line-height:var(--mk-card-title-leading);font-weight:var(--mk-card-title-weight);letter-spacing:var(--mk-card-title-tracking)}.type-cta-title{font-size:var(--mk-cta-title-size);line-height:var(--mk-cta-title-leading);font-weight:var(--mk-cta-title-weight);letter-spacing:var(--mk-cta-title-tracking)}.type-hero-subtitle{font-size:var(--mk-hero-subtitle-size);line-height:var(--mk-hero-subtitle-leading);font-weight:var(--mk-hero-subtitle-weight);letter-spacing:var(--mk-hero-subtitle-tracking)}.type-hero-title{font-size:var(--mk-hero-title-size);line-height:var(--mk-hero-title-leading);font-weight:var(--mk-hero-title-weight);letter-spacing:var(--mk-hero-title-tracking)}.type-section-subtitle{font-size:var(--mk-section-subtitle-size);line-height:var(--mk-section-subtitle-leading);font-weight:var(--mk-section-subtitle-weight);letter-spacing:var(--mk-section-subtitle-tracking)}.type-section-title{font-size:var(--mk-section-title-size);line-height:var(--mk-section-title-leading);font-weight:var(--mk-section-title-weight);letter-spacing:var(--mk-section-title-tracking)}.text-\\[14px\\]\\/\\[20px\\]{font-size:14px;line-height:20px}.text-\\[18px\\]\\/\\[24px\\]{font-size:18px;line-height:24px}.text-\\[200px\\]\\/\\[200px\\]{font-size:200px;line-height:200px}.text-\\[0\\.85em\\]{font-size:.85em}.text-\\[0\\.875em\\]{font-size:.875em}.text-\\[11px\\]{font-size:11px}.text-\\[12px\\]{font-size:12px}.text-\\[13px\\]{font-size:13px}.text-\\[14px\\]{font-size:14px}.text-\\[18px\\]{font-size:18px}.text-\\[32px\\]{font-size:32px}.text-\\[48px\\]{font-size:48px}.text-\\[length\\:min\\(var\\(--mk-hero-title-size\\)\\,calc\\(\\(100vw-40px\\)\\/9\\.5\\)\\)\\]\\!{font-size:min(var(--mk-hero-title-size), calc((100vw - 40px) / 9.5))!important}.leading-\\[14px\\]{--tw-leading:14px;line-height:14px}.leading-\\[16px\\]{--tw-leading:16px;line-height:16px}.leading-\\[18px\\]{--tw-leading:18px;line-height:18px}.leading-\\[22px\\]{--tw-leading:22px;line-height:22px}.leading-\\[36px\\]{--tw-leading:36px;line-height:36px}.leading-\\[48px\\]{--tw-leading:48px;line-height:48px}.leading-none{--tw-leading:1;line-height:1}.leading-none\\!{--tw-leading:1!important;line-height:1!important}.font-\\[456\\]{--tw-font-weight:456;font-weight:456}.font-\\[652\\]{--tw-font-weight:652;font-weight:652}.font-\\[790\\]{--tw-font-weight:790;font-weight:790}.font-bold{--tw-font-weight:700;font-weight:700}.font-medium{--tw-font-weight:500;font-weight:500}.font-normal{--tw-font-weight:400;font-weight:400}.font-semibold{--tw-font-weight:600;font-weight:600}.tracking-\\[-0\\.4px\\]{--tw-tracking:-.4px;letter-spacing:-.4px}.tracking-\\[-0\\.6px\\]{--tw-tracking:-.6px;letter-spacing:-.6px}.tracking-\\[0\\.2px\\]{--tw-tracking:.2px;letter-spacing:.2px}.text-balance{text-wrap:balance}.text-pretty{text-wrap:pretty}.text-wrap{text-wrap:wrap}.whitespace-nowrap{white-space:nowrap}.whitespace-pre-line{white-space:pre-line}.faded-tertiary{color:hsl(var(--text-faded-tertiary));mix-blend-mode:multiply}.faded-tertiary:is(.dark *){mix-blend-mode:lighten}.text-\\[hsl\\(0_0\\%_100\\%\\)\\]{color:#fff}.text-\\[hsl\\(0_0\\%_100\\%\\/60\\%\\)\\]{color:#fff9}.text-\\[hsl\\(var\\(--neutral-0\\)\\)\\]{color:hsl(var(--neutral-0))}.text-\\[hsl\\(var\\(--neutral-100\\)\\)\\]{color:hsl(var(--neutral-100))}.text-background-secondary{color:hsl(var(--background-secondary))}.text-glass-text-disabled{color:hsl(var(--glass-text-disabled))}.text-glass-text-inverse{color:hsl(var(--glass-text-inverse))}.text-glass-text-on-disabled{color:hsl(var(--glass-text-on-disabled))}.text-glass-text-primary{color:hsl(var(--glass-text-primary))}.text-glass-text-secondary{color:hsl(var(--glass-text-secondary))}.text-glass-text-unique-on-coachmark{color:hsl(var(--glass-text-unique-on-coachmark))}.text-glass-text-unique-on-tooltip{color:hsl(var(--glass-text-unique-on-tooltip))}.text-inherit{color:inherit}.text-text-disabled{color:hsl(var(--text-disabled))}.text-text-faded-tertiary{color:hsl(var(--text-faded-tertiary))}.text-text-inverse{color:hsl(var(--text-inverse))}.text-text-negative{color:hsl(var(--text-negative))}.text-text-on-brand{color:hsl(var(--text-on-brand))}.text-text-on-negative-primary{color:hsl(var(--text-on-negative-primary))}.text-text-on-positive{color:hsl(var(--text-on-positive))}.text-text-on-warning{color:hsl(var(--text-on-warning))}.text-text-positive{color:hsl(var(--text-positive))}.text-text-primary{color:hsl(var(--text-primary))}.text-text-secondary{color:hsl(var(--text-secondary))}.text-text-tertiary{color:hsl(var(--text-tertiary))}.uppercase{text-transform:uppercase}.italic{font-style:italic}.tabular-nums{--tw-numeric-spacing:tabular-nums;font-variant-numeric:var(--tw-ordinal,) var(--tw-slashed-zero,) var(--tw-numeric-figure,) var(--tw-numeric-spacing,) var(--tw-numeric-fraction,)}.underline{text-underline-offset:16%;text-decoration-skip-ink:auto;text-decoration-line:underline;text-decoration-thickness:.0700001em}.no-underline{text-decoration-line:none}.underline{text-decoration-line:underline}.decoration-dotted{text-decoration-style:dotted}.decoration-\\[0\\.08em\\]{text-decoration-thickness:.08em}.decoration-\\[0\\.75px\\]{text-decoration-thickness:.75px}.decoration-from-font{text-decoration-thickness:from-font}.underline-offset-2{text-underline-offset:2px}.underline-offset-4{text-underline-offset:4px}.underline-offset-\\[0\\.15em\\]{text-underline-offset:.15em}.underline-offset-\\[3px\\]{text-underline-offset:3px}.underline-offset-auto{text-underline-offset:auto}.caret-text-primary{caret-color:hsl(var(--text-primary))}.opacity-0{opacity:0}.opacity-10{opacity:.1}.opacity-25{opacity:.25}.opacity-30{opacity:.3}.opacity-50{opacity:.5}.opacity-60{opacity:.6}.opacity-100{opacity:1}.shadow{--tw-shadow:var(--shadow-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_4px_12px_rgba\\(0\\,0\\,0\\,0\\.15\\)\\]{--tw-shadow:0 4px 12px var(--tw-shadow-color,#00000026);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0px_12px_32px_rgba\\(0\\,0\\,0\\,0\\.08\\)\\]{--tw-shadow:0px 12px 32px var(--tw-shadow-color,#00000014);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-dropdown{--tw-shadow:var(--shadow-dropdown-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-glass{--tw-shadow:0 12px 80px var(--tw-shadow-color,#00000029);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-image-inset{--tw-shadow:var(--shadow-image-inset-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-inset-1{--tw-shadow:inset 0px 0px 0px 1px var(--tw-shadow-color,#0000);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-logo-inset{--tw-shadow:var(--shadow-logo-inset-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.ring{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.ring-2{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-border-secondary{--tw-shadow-color:hsl(var(--border-secondary))}@supports (color:color-mix(in lab, red, red)){.shadow-border-secondary{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-secondary)) var(--tw-shadow-alpha), transparent)}}.shadow-border-tertiary{--tw-shadow-color:hsl(var(--border-tertiary))}@supports (color:color-mix(in lab, red, red)){.shadow-border-tertiary{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-tertiary)) var(--tw-shadow-alpha), transparent)}}.shadow-border-tertiary-hover{--tw-shadow-color:hsl(var(--border-tertiary-hover))}@supports (color:color-mix(in lab, red, red)){.shadow-border-tertiary-hover{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-tertiary-hover)) var(--tw-shadow-alpha), transparent)}}.shadow-glass-border-disabled{--tw-shadow-color:hsl(var(--glass-border-disabled))}@supports (color:color-mix(in lab, red, red)){.shadow-glass-border-disabled{--tw-shadow-color:color-mix(in oklab, hsl(var(--glass-border-disabled)) var(--tw-shadow-alpha), transparent)}}.shadow-glass-border-secondary{--tw-shadow-color:hsl(var(--glass-border-secondary))}@supports (color:color-mix(in lab, red, red)){.shadow-glass-border-secondary{--tw-shadow-color:color-mix(in oklab, hsl(var(--glass-border-secondary)) var(--tw-shadow-alpha), transparent)}}.shadow-glass-border-secondary-hover{--tw-shadow-color:hsl(var(--glass-border-secondary-hover))}@supports (color:color-mix(in lab, red, red)){.shadow-glass-border-secondary-hover{--tw-shadow-color:color-mix(in oklab, hsl(var(--glass-border-secondary-hover)) var(--tw-shadow-alpha), transparent)}}.ring-background-negative-primary{--tw-ring-color:hsl(var(--background-negative-primary))}.ring-background-primary{--tw-ring-color:hsl(var(--background-primary))}.outline-hidden{--tw-outline-style:none;outline-style:none}@media (forced-colors:active){.outline-hidden{outline-offset:2px;outline:2px solid #0000}}.outline{outline-style:var(--tw-outline-style);outline-width:1px}.outline-\\[1\\.5px\\]{outline-style:var(--tw-outline-style);outline-width:1.5px}.outline-offset-\\[-1\\.5px\\]{outline-offset:-1.5px}.outline-border-primary{outline-color:hsl(var(--border-primary))}.blur{--tw-blur:blur(8px);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.blur-\\[2px\\]{--tw-blur:blur(2px);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.blur-\\[6px\\]{--tw-blur:blur(6px);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.blur-none{--tw-blur: ;filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.drop-shadow-\\[0px_8\\.989px_13\\.483px_rgba\\(0\\,0\\,0\\,0\\.04\\)\\]{--tw-drop-shadow-size:drop-shadow(0px 8.989px 13.483px var(--tw-drop-shadow-color,#0000000a));--tw-drop-shadow:var(--tw-drop-shadow-size);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.drop-shadow-\\[0px_12px_40px_rgba\\(0\\,0\\,0\\,0\\.16\\)\\]{--tw-drop-shadow-size:drop-shadow(0px 12px 40px var(--tw-drop-shadow-color,#00000029));--tw-drop-shadow:var(--tw-drop-shadow-size);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.filter{filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.backdrop-blur-\\[16px\\]{--tw-backdrop-blur:blur(16px);-webkit-backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,)}.backdrop-blur-\\[24px\\],.backdrop-blur-glass{--tw-backdrop-blur:blur(24px);-webkit-backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,)}.backdrop-filter{-webkit-backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,)}.transition{transition-property:color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to,opacity,box-shadow,transform,translate,scale,rotate,filter,-webkit-backdrop-filter,backdrop-filter,display,content-visibility,overlay,pointer-events;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[background-color\\]{transition-property:background-color;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[clip-path\\]{transition-property:clip-path;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[color\\,opacity\\]{transition-property:color,opacity;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[height\\,opacity\\]{transition-property:height,opacity;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[max-height\\]{transition-property:max-height;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[opacity\\,scale\\,filter\\]{transition-property:opacity,scale,filter;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[opacity\\,translate\\,filter\\]{transition-property:opacity,translate,filter;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[opacity\\,translate\\,visibility\\]{transition-property:opacity,translate,visibility;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[padding-bottom\\]{transition-property:padding-bottom;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[transform\\,opacity\\]{transition-property:transform,opacity;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-\\[width\\]{transition-property:width;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-all{transition-property:all;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-colors{transition-property:color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-colors\\!{transition-property:color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to!important;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function))!important;transition-duration:var(--tw-duration,var(--default-transition-duration))!important}.transition-opacity{transition-property:opacity;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-transform{transition-property:transform,translate,scale,rotate;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.duration-150{--tw-duration:.15s;transition-duration:.15s}.duration-200{--tw-duration:.2s;transition-duration:.2s}.duration-300{--tw-duration:.3s;transition-duration:.3s}.duration-500{--tw-duration:.5s;transition-duration:.5s}.duration-700{--tw-duration:.7s;transition-duration:.7s}.ease-\\[cubic-bezier\\(0\\.19\\,1\\,0\\.22\\,1\\)\\]{--tw-ease:cubic-bezier(.19,1,.22,1);transition-timing-function:cubic-bezier(.19,1,.22,1)}.ease-in-out{--tw-ease:var(--ease-in-out);transition-timing-function:var(--ease-in-out)}.ease-out{--tw-ease:var(--ease-out);transition-timing-function:var(--ease-out)}.will-change-auto{will-change:auto}.will-change-transform{will-change:transform}.outline-none{--tw-outline-style:none;outline-style:none}.outline-solid{--tw-outline-style:solid;outline-style:solid}.select-none{-webkit-user-select:none;user-select:none}.select-text{-webkit-user-select:text;user-select:text}.\\[--blog-nav-height\\:62px\\]{--blog-nav-height:62px}.\\[--container-x-padding\\:20px\\]{--container-x-padding:20px}.\\[--grid-row-gap\\:32px\\]{--grid-row-gap:32px}.\\[--grid-row-gap\\:40px\\]{--grid-row-gap:40px}.\\[--grid-row-gap\\:64px\\]{--grid-row-gap:64px}.\\[--grid-row-gap\\:80px\\]{--grid-row-gap:80px}.\\[--grid-row-gap\\:var\\(--mk-hero-heading\\)\\]{--grid-row-gap:var(--mk-hero-heading)}.\\[--label-w\\:190px\\]{--label-w:190px}.\\[--tw-enter-opacity\\:0\\]{--tw-enter-opacity:0}.\\[--tw-exit-opacity\\:0\\]{--tw-exit-opacity:0}.\\[clip-path\\:inset\\(0\\)\\]{clip-path:inset(0)}.\\[clip-path\\:inset\\(0\\)\\]\\!{clip-path:inset(0)!important}.\\[clip-path\\:inset\\(0_round_24px\\)\\]{clip-path:inset(0 round 24px)}.\\[clip-path\\:inset\\(2px\\)\\]{clip-path:inset(2px)}.\\[grid-area\\:1\\/1\\]{grid-area:1/1}.\\[overflow-anchor\\:none\\]{overflow-anchor:none}.\\[text-box\\:trim-both_cap_alphabetic\\]{text-box:trim-both cap alphabetic}.\\[text-decoration-skip-ink\\:none\\]{text-decoration-skip-ink:none}.ring-inset{--tw-ring-inset:inset}.section-content-gap{--grid-row-gap:var(--mk-section-content)}@media (min-width:1200px) and (hover:hover) and (pointer:fine){.group-hover\\:max-h-\\[48px\\]:is(:where(.group):hover *){max-height:48px}.group-hover\\:border-border-tertiary:is(:where(.group):hover *){border-color:hsl(var(--border-tertiary))}.group-hover\\:bg-background-inverse\\/32:is(:where(.group):hover *){background-color:hsl(var(--background-inverse))}@supports (color:color-mix(in lab, red, red)){.group-hover\\:bg-background-inverse\\/32:is(:where(.group):hover *){background-color:color-mix(in oklab, hsl(var(--background-inverse)) 32%, transparent)}}.group-hover\\:text-text-primary:is(:where(.group):hover *){color:hsl(var(--text-primary))}.group-hover\\:underline:is(:where(.group):hover *){text-underline-offset:16%;text-decoration-skip-ink:auto;text-decoration-line:underline;text-decoration-thickness:.0700001em}.group-hover\\:opacity-100:is(:where(.group):hover *){opacity:1}.group-hover\\:\\[clip-path\\:inset\\(0\\)\\]:is(:where(.group):hover *){clip-path:inset(0)}.group-hover\\/copy\\:visible:is(:where(.group\\/copy):hover *){visibility:visible}.group-hover\\/copy\\:translate-y-0:is(:where(.group\\/copy):hover *){--tw-translate-y:0px;translate:var(--tw-translate-x) var(--tw-translate-y)}.group-hover\\/copy\\:opacity-100:is(:where(.group\\/copy):hover *){opacity:1}.group-hover\\/copy\\:backdrop-blur-glass:is(:where(.group\\/copy):hover *){--tw-backdrop-blur:blur(24px);-webkit-backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,)}}.group-focus-visible\\/copy\\:visible:is(:where(.group\\/copy):focus-visible *){visibility:visible}.group-focus-visible\\/copy\\:translate-y-0:is(:where(.group\\/copy):focus-visible *){--tw-translate-y:0px;translate:var(--tw-translate-x) var(--tw-translate-y)}.group-focus-visible\\/copy\\:opacity-100:is(:where(.group\\/copy):focus-visible *){opacity:1}.group-focus-visible\\/copy\\:backdrop-blur-glass:is(:where(.group\\/copy):focus-visible *){--tw-backdrop-blur:blur(24px);-webkit-backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);backdrop-filter:var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,) var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,) var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,)}.group-active\\/copy\\:opacity-100:is(:where(.group\\/copy):active *){opacity:1}.group-data-\\[align\\=center\\]\\:left-1\\/2:is(:where(.group)[data-align=center] *){left:50%}.group-data-\\[align\\=center\\]\\:-translate-x-1\\/2:is(:where(.group)[data-align=center] *){--tw-translate-x:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}.group-data-\\[align\\=end\\]\\:right-16:is(:where(.group)[data-align=end] *){right:16px}.group-data-\\[align\\=start\\]\\:left-16:is(:where(.group)[data-align=start] *){left:16px}.group-data-\\[side\\=bottom\\]\\:top-\\[-7px\\]:is(:where(.group)[data-side=bottom] *){top:-7px}.group-data-\\[side\\=bottom\\]\\:hidden:is(:where(.group)[data-side=bottom] *){display:none}.group-data-\\[side\\=left\\]\\:right-\\[-7px\\]:is(:where(.group)[data-side=left] *){right:-7px}.group-data-\\[side\\=left\\]\\:hidden:is(:where(.group)[data-side=left] *){display:none}.group-data-\\[side\\=left\\]\\:rotate-180:is(:where(.group)[data-side=left] *){rotate:180deg}.group-data-\\[side\\=right\\]\\:left-\\[-7px\\]:is(:where(.group)[data-side=right] *){left:-7px}.group-data-\\[side\\=right\\]\\:hidden:is(:where(.group)[data-side=right] *){display:none}.group-data-\\[side\\=top\\]\\:bottom-\\[-7px\\]:is(:where(.group)[data-side=top] *){bottom:-7px}.group-data-\\[side\\=top\\]\\:hidden:is(:where(.group)[data-side=top] *){display:none}.group-data-\\[side\\=top\\]\\:rotate-180:is(:where(.group)[data-side=top] *),.group-data-\\[state\\=open\\]\\:rotate-180:is(:where(.group)[data-state=open] *){rotate:180deg}.placeholder\\:text-body::placeholder{letter-spacing:.2px;font-size:16px;font-weight:456;line-height:22px}.placeholder\\:text-compact::placeholder{letter-spacing:.2px;font-size:14px;font-weight:456;line-height:20px}.placeholder\\:text-glass-text-secondary::placeholder{color:hsl(var(--glass-text-secondary))}.placeholder\\:text-text-tertiary::placeholder{color:hsl(var(--text-tertiary))}.placeholder\\:select-none::placeholder{-webkit-user-select:none;user-select:none}.before\\:bg-current:before{content:var(--tw-content);background-color:currentColor}.before\\:bg-text-secondary:before{content:var(--tw-content);background-color:hsl(var(--text-secondary))}.after\\:pointer-events-none:after{content:var(--tw-content);pointer-events:none}.after\\:absolute:after{content:var(--tw-content);position:absolute}.after\\:-inset-12:after{content:var(--tw-content);inset:-12px}.after\\:inset-0:after{content:var(--tw-content);inset:0}.after\\:-inset-x-12:after{content:var(--tw-content);inset-inline:-12px}.after\\:top-0:after{content:var(--tw-content);top:0}.after\\:-bottom-12:after{content:var(--tw-content);bottom:-12px}.after\\:rounded-8:after{content:var(--tw-content);border-radius:8px}.after\\:rounded-\\[30\\%\\]:after{content:var(--tw-content);border-radius:30%}.after\\:rounded-\\[inherit\\]:after{content:var(--tw-content);border-radius:inherit}.after\\:rounded-card:after{content:var(--tw-content);border-radius:var(--mk-card-radius)}.after\\:shadow-image-inset:after{content:var(--tw-content);--tw-shadow:var(--shadow-image-inset-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.after\\:shadow-logo-inset:after{content:var(--tw-content);--tw-shadow:var(--shadow-logo-inset-value);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.after\\:ring-1:after{content:var(--tw-content);--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.after\\:ring-border-secondary:after{content:var(--tw-content);--tw-ring-color:hsl(var(--border-secondary))}.after\\:content-\\[\\'\\'\\]:after{--tw-content:"";content:var(--tw-content)}.after\\:ring-inset:after{content:var(--tw-content);--tw-ring-inset:inset}.first\\:border-t-0:first-child{border-top-style:var(--tw-border-style);border-top-width:0}.first\\:pt-0:first-child{padding-top:0}.first\\:pt-24:first-child{padding-top:24px}.last\\:border-b-0:last-child{border-bottom-style:var(--tw-border-style);border-bottom-width:0}.last\\:pr-0:last-child{padding-right:0}.focus-within\\:ring-2:focus-within{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.focus-within\\:ring-4:focus-within{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(4px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.focus-within\\:ring-\\[hsl\\(var\\(--blue-60\\)\\/50\\%\\)\\]:focus-within{--tw-ring-color:hsl(var(--blue-60)/50%)}.focus-within\\:ring-text-primary:focus-within{--tw-ring-color:hsl(var(--text-primary))}@media (min-width:1200px) and (hover:hover) and (pointer:fine){.hover\\:border-border-tertiary:hover{border-color:hsl(var(--border-tertiary))}.hover\\:bg-\\(--faq-entry-hover-bg\\,hsl\\(var\\(--background-secondary-hover\\)\\)\\):hover{background-color:var(--faq-entry-hover-bg,hsl(var(--background-secondary-hover)))}.hover\\:bg-background-inverse-hover:hover{background-color:hsl(var(--background-inverse-hover))}.hover\\:bg-background-primary-hover:hover{background-color:hsl(var(--background-primary-hover))}.hover\\:bg-background-secondary:hover{background-color:hsl(var(--background-secondary))}.hover\\:bg-background-tertiary:hover{background-color:hsl(var(--background-tertiary))}.hover\\:bg-background-tertiary-hover:hover{background-color:hsl(var(--background-tertiary-hover))}.hover\\:bg-glass-background-inverse-hover:hover{background-color:hsl(var(--glass-background-inverse-hover))}.hover\\:bg-glass-background-primary-hover:hover{background-color:hsl(var(--glass-background-primary-hover))}.hover\\:bg-glass-background-primary-inverse-hover:hover{background-color:hsl(var(--glass-background-primary-inverse-hover))}.hover\\:bg-glass-background-secondary-hover:hover{background-color:hsl(var(--glass-background-secondary-hover))}.hover\\:bg-glass-background-unique-cell-button-hover:hover{background-color:hsl(var(--glass-background-unique-cell-button-hover))}.hover\\:text-glass-text-primary:hover{color:hsl(var(--glass-text-primary))}.hover\\:text-text-primary:hover{color:hsl(var(--text-primary))}.hover\\:text-text-secondary:hover{color:hsl(var(--text-secondary))}.hover\\:underline:hover{text-underline-offset:16%;text-decoration-skip-ink:auto;text-decoration-line:underline;text-decoration-thickness:.0700001em}.hover\\:opacity-70:hover{opacity:.7}.hover\\:opacity-80:hover{opacity:.8}.hover\\:opacity-100:hover{opacity:1}.hover\\:shadow-border-secondary-hover:hover{--tw-shadow-color:hsl(var(--border-secondary-hover))}@supports (color:color-mix(in lab, red, red)){.hover\\:shadow-border-secondary-hover:hover{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-secondary-hover)) var(--tw-shadow-alpha), transparent)}}.hover\\:shadow-border-tertiary-hover:hover{--tw-shadow-color:hsl(var(--border-tertiary-hover))}@supports (color:color-mix(in lab, red, red)){.hover\\:shadow-border-tertiary-hover:hover{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-tertiary-hover)) var(--tw-shadow-alpha), transparent)}}.hover\\:shadow-glass-border-secondary-hover:hover{--tw-shadow-color:hsl(var(--glass-border-secondary-hover))}@supports (color:color-mix(in lab, red, red)){.hover\\:shadow-glass-border-secondary-hover:hover{--tw-shadow-color:color-mix(in oklab, hsl(var(--glass-border-secondary-hover)) var(--tw-shadow-alpha), transparent)}}}.focus\\:ring-2:focus{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(2px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.focus\\:ring-text-primary:focus{--tw-ring-color:hsl(var(--text-primary))}.focus-visible\\:rounded-8:focus-visible{border-radius:8px}.focus-visible\\:bg-background-secondary:focus-visible{background-color:hsl(var(--background-secondary))}.focus-visible\\:bg-background-tertiary:focus-visible{background-color:hsl(var(--background-tertiary))}.focus-visible\\:bg-glass-background-primary-hover:focus-visible{background-color:hsl(var(--glass-background-primary-hover))}.focus-visible\\:ring-4:focus-visible{--tw-ring-shadow:var(--tw-ring-inset,) 0 0 0 calc(4px + var(--tw-ring-offset-width)) var(--tw-ring-color,currentcolor);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.focus-visible\\:ring-\\[hsl\\(var\\(--blue-60\\)\\/50\\%\\)\\]:focus-visible{--tw-ring-color:hsl(var(--blue-60)/50%)}.focus-visible\\:outline-2:focus-visible{outline-style:var(--tw-outline-style);outline-width:2px}.focus-visible\\:outline-offset-4:focus-visible{outline-offset:4px}.focus-visible\\:outline-none:focus-visible{--tw-outline-style:none;outline-style:none}.active\\:cursor-grabbing:active{cursor:grabbing}.active\\:bg-background-inverse-hover:active{background-color:hsl(var(--background-inverse-hover))}.active\\:bg-background-primary-hover:active{background-color:hsl(var(--background-primary-hover))}.active\\:bg-background-secondary:active{background-color:hsl(var(--background-secondary))}.active\\:bg-background-tertiary-hover:active{background-color:hsl(var(--background-tertiary-hover))}.active\\:bg-glass-background-inverse-hover:active{background-color:hsl(var(--glass-background-inverse-hover))}.active\\:bg-glass-background-primary-inverse-hover:active{background-color:hsl(var(--glass-background-primary-inverse-hover))}.active\\:bg-glass-background-secondary-hover:active{background-color:hsl(var(--glass-background-secondary-hover))}.active\\:bg-glass-background-unique-cell-button-hover:active{background-color:hsl(var(--glass-background-unique-cell-button-hover))}.active\\:shadow-border-tertiary-hover:active{--tw-shadow-color:hsl(var(--border-tertiary-hover))}@supports (color:color-mix(in lab, red, red)){.active\\:shadow-border-tertiary-hover:active{--tw-shadow-color:color-mix(in oklab, hsl(var(--border-tertiary-hover)) var(--tw-shadow-alpha), transparent)}}.active\\:shadow-glass-border-secondary-hover:active{--tw-shadow-color:hsl(var(--glass-border-secondary-hover))}@supports (color:color-mix(in lab, red, red)){.active\\:shadow-glass-border-secondary-hover:active{--tw-shadow-color:color-mix(in oklab, hsl(var(--glass-border-secondary-hover)) var(--tw-shadow-alpha), transparent)}}.disabled\\:cursor-not-allowed:disabled{cursor:not-allowed}.disabled\\:bg-background-disabled:disabled{background-color:hsl(var(--background-disabled))}.disabled\\:text-text-disabled:disabled,.disabled\\:placeholder\\:text-text-disabled:disabled::placeholder{color:hsl(var(--text-disabled))}.data-\\[side\\=bottom\\]\\:\\[--tw-enter-translate-y\\:-4px\\][data-side=bottom]{--tw-enter-translate-y:-4px}.data-\\[side\\=bottom\\]\\:\\[--tw-exit-translate-y\\:-4px\\][data-side=bottom]{--tw-exit-translate-y:-4px}.data-\\[side\\=left\\]\\:\\[--tw-enter-translate-x\\:4px\\][data-side=left]{--tw-enter-translate-x:4px}.data-\\[side\\=left\\]\\:\\[--tw-exit-translate-x\\:4px\\][data-side=left]{--tw-exit-translate-x:4px}.data-\\[side\\=right\\]\\:\\[--tw-enter-translate-x\\:-4px\\][data-side=right]{--tw-enter-translate-x:-4px}.data-\\[side\\=right\\]\\:\\[--tw-exit-translate-x\\:-4px\\][data-side=right]{--tw-exit-translate-x:-4px}.data-\\[side\\=top\\]\\:\\[--tw-enter-translate-y\\:4px\\][data-side=top]{--tw-enter-translate-y:4px}.data-\\[side\\=top\\]\\:\\[--tw-exit-translate-y\\:4px\\][data-side=top]{--tw-exit-translate-y:4px}.data-\\[state\\=open\\]\\:pb-12[data-state=open]{padding-bottom:12px}.data-\\[state\\=open\\]\\:pb-\\[10px\\][data-state=open]{padding-bottom:10px}@media (prefers-reduced-motion:reduce){.motion-reduce\\:scale-100{--tw-scale-x:100%;--tw-scale-y:100%;--tw-scale-z:100%;scale:var(--tw-scale-x) var(--tw-scale-y)}.motion-reduce\\:blur-none{--tw-blur: ;filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.motion-reduce\\:transition-opacity{transition-property:opacity;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.motion-reduce\\:transition-none{transition-property:none}}@media (min-width:560px){.min-\\[560px\\]\\:px-64{padding-inline:64px}}@media (min-width:720px){.min-720\\:flex{display:flex}.min-720\\:w-fit{width:fit-content}.min-720\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.min-720\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.min-720\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.min-720\\:grid-cols-\\[repeat\\(auto-fit\\,minmax\\(140px\\,1fr\\)\\)\\]{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}.min-720\\:flex-row{flex-direction:row}.min-720\\:items-center{align-items:center}.min-720\\:gap-48{gap:48px}.min-720\\:rounded-full{border-radius:9999px}.min-720\\:px-16{padding-inline:16px}.min-720\\:px-20{padding-inline:20px}.min-720\\:px-24{padding-inline:24px}.min-720\\:ps-24{padding-inline-start:24px}.min-720\\:pt-0{padding-top:0}.min-720\\:pb-12{padding-bottom:12px}.min-720\\:pb-24{padding-bottom:24px}.min-720\\:pb-32{padding-bottom:32px}.min-720\\:\\[--container-x-padding\\:24px\\]{--container-x-padding:24px}}@media (min-width:768px){.min-768\\:static{position:static}.min-768\\:-top-40{top:-40px}.min-768\\:top-20{top:20px}.min-768\\:top-32{top:32px}.min-768\\:-left-40{left:-40px}.min-768\\:left-20{left:20px}.min-768\\:left-32{left:32px}.min-768\\:order-last{order:9999}.min-768\\:order-none{order:0}.min-768\\:col-8{grid-column:8}.min-768\\:col-\\[1\\/span_4\\]{grid-column:1/span 4}.min-768\\:col-\\[2\\/span_6\\]{grid-column:2/span 6}.min-768\\:col-\\[3\\/span_6\\]{grid-column:3/span 6}.min-768\\:col-\\[5\\/span_3\\]{grid-column:5/span 3}.min-768\\:col-\\[5\\/span_4\\]{grid-column:5/span 4}.min-768\\:col-span-1{grid-column:span 1/span 1}.min-768\\:col-span-2{grid-column:span 2/span 2}.min-768\\:col-span-3{grid-column:span 3/span 3}.min-768\\:col-span-4{grid-column:span 4/span 4}.min-768\\:col-span-5{grid-column:span 5/span 5}.min-768\\:col-span-6{grid-column:span 6/span 6}.min-768\\:col-span-7{grid-column:span 7/span 7}.min-768\\:col-span-8{grid-column:span 8/span 8}.min-768\\:col-start-1{grid-column-start:1}.min-768\\:col-start-2{grid-column-start:2}.min-768\\:col-start-3{grid-column-start:3}.min-768\\:col-start-6{grid-column-start:6}.min-768\\:row-\\[1\\/span_2\\]{grid-row:1/span 2}.min-768\\:row-span-3{grid-row:span 3/span 3}.min-768\\:row-start-1{grid-row-start:1}.min-768\\:row-start-2{grid-row-start:2}.min-768\\:row-start-3{grid-row-start:3}.min-768\\:-mx-32{margin-inline:-32px}.min-768\\:mx-0{margin-inline:0}.min-768\\:-mt-\\[8\\%\\]{margin-top:-8%}.min-768\\:mt-\\[26\\%\\]{margin-top:26%}.min-768\\:-mb-32{margin-bottom:-32px}.min-768\\:block{display:block}.min-768\\:flex{display:flex}.min-768\\:grid{display:grid}.min-768\\:hidden{display:none}.min-768\\:inline{display:inline}.min-768\\:aspect-\\[14\\/13\\]{aspect-ratio:14/13}.min-768\\:aspect-\\[17\\/5\\]{aspect-ratio:17/5}.min-768\\:aspect-\\[407\\/480\\]{aspect-ratio:407/480}.min-768\\:size-28{width:28px;height:28px}.min-768\\:size-32{width:32px;height:32px}.min-768\\:size-40{width:40px;height:40px}.min-768\\:size-64{width:64px;height:64px}.min-768\\:size-80{width:80px;height:80px}.min-768\\:size-\\[62\\.921px\\]{width:62.921px;height:62.921px}.min-768\\:size-\\[160px\\]{width:160px;height:160px}.min-768\\:h-40{height:40px}.min-768\\:h-52{height:52px}.min-768\\:h-56{height:56px}.min-768\\:h-64{height:64px}.min-768\\:h-\\[141\\.6px\\]{height:141.6px}.min-768\\:h-\\[250px\\]{height:250px}.min-768\\:h-\\[280px\\]{height:280px}.min-768\\:h-\\[320px\\]{height:320px}.min-768\\:h-\\[360px\\]{height:360px}.min-768\\:h-\\[384px\\]{height:384px}.min-768\\:h-\\[400px\\]{height:400px}.min-768\\:h-\\[480px\\]{height:480px}.min-768\\:h-\\[560px\\]{height:560px}.min-768\\:h-\\[1034px\\]{height:1034px}.min-768\\:h-auto{height:auto}.min-768\\:min-h-0{min-height:0}.min-768\\:min-h-\\[5lh\\]{min-height:5lh}.min-768\\:min-h-\\[48px\\]{min-height:48px}.min-768\\:min-h-\\[480px\\]{min-height:480px}.min-768\\:min-h-\\[min\\(820px\\,calc\\(100svh-124px\\)\\)\\]{min-height:min(820px,100svh - 124px)}.min-768\\:w-\\(--problem-card-desktop-width\\){width:var(--problem-card-desktop-width)}.min-768\\:w-\\[34\\%\\]{width:34%}.min-768\\:w-\\[35px\\]{width:35px}.min-768\\:w-\\[41\\.667px\\]{width:41.667px}.min-768\\:w-\\[80\\%\\]{width:80%}.min-768\\:w-\\[160px\\]{width:160px}.min-768\\:w-\\[190px\\]{width:190px}.min-768\\:w-\\[240px\\]{width:240px}.min-768\\:w-\\[318\\.4px\\]{width:318.4px}.min-768\\:w-\\[540px\\]{width:540px}.min-768\\:w-\\[calc\\(\\(100\\%-40px\\)\\/3\\)\\]{width:calc(33.3333% - 13.3333px)}.min-768\\:w-\\[calc\\(50\\%-10px\\)\\]{width:calc(50% - 10px)}.min-768\\:w-\\[max\\(100\\%\\,1200px\\,100vh\\)\\]{width:max(100%,1200px,100vh)}.min-768\\:w-auto{width:auto}.min-768\\:w-full{width:100%}.min-768\\:max-w-2\\/3{max-width:66.6667%}.min-768\\:max-w-\\[100\\%\\]{max-width:100%}.min-768\\:max-w-\\[300px\\]{max-width:300px}.min-768\\:max-w-\\[calc\\(75\\%-5px\\)\\]{max-width:calc(75% - 5px)}.min-768\\:min-w-0{min-width:0}.min-768\\:flex-1{flex:1}.min-768\\:grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}.min-768\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.min-768\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.min-768\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.min-768\\:grid-cols-8,.min-768\\:grid-cols-\\[repeat\\(8\\,minmax\\(0\\,1fr\\)\\)\\]{grid-template-columns:repeat(8,minmax(0,1fr))}.min-768\\:grid-rows-3{grid-template-rows:repeat(3,minmax(0,1fr))}.min-768\\:flex-col{flex-direction:column}.min-768\\:flex-row{flex-direction:row}.min-768\\:flex-wrap{flex-wrap:wrap}.min-768\\:items-center{align-items:center}.min-768\\:items-start{align-items:flex-start}.min-768\\:justify-center{justify-content:center}.min-768\\:justify-start{justify-content:flex-start}.min-768\\:gap-16{gap:16px}.min-768\\:gap-20{gap:20px}.min-768\\:gap-48{gap:48px}.min-768\\:gap-px{gap:1px}.min-768\\:gap-x-16{column-gap:16px}.min-768\\:gap-x-20{column-gap:20px}.min-768\\:gap-x-32{column-gap:32px}.min-768\\:gap-x-\\[28\\.8px\\]{column-gap:28.8px}.min-768\\:gap-y-0{row-gap:0}.min-768\\:gap-y-8{row-gap:8px}.min-768\\:gap-y-16{row-gap:16px}.min-768\\:gap-y-20{row-gap:20px}.min-768\\:gap-y-32{row-gap:32px}.min-768\\:gap-y-40{row-gap:40px}.min-768\\:gap-y-64{row-gap:64px}.min-768\\:gap-y-120{row-gap:120px}.min-768\\:overflow-hidden{overflow:hidden}.min-768\\:overflow-visible{overflow:visible}.min-768\\:rounded-20{border-radius:20px}.min-768\\:rounded-32{border-radius:32px}.min-768\\:rounded-t-20{border-top-left-radius:20px;border-top-right-radius:20px}.min-768\\:rounded-br-0{border-bottom-right-radius:0}.min-768\\:rounded-bl-0{border-bottom-left-radius:0}.min-768\\:border-b-0{border-bottom-style:var(--tw-border-style);border-bottom-width:0}.min-768\\:bg-background-primary{background-color:hsl(var(--background-primary))}.min-768\\:bg-divider{background-color:hsl(var(--divider))}.min-768\\:p-0{padding:0}.min-768\\:p-20{padding:20px}.min-768\\:p-32{padding:32px}.min-768\\:p-40{padding:40px}.min-768\\:px-0{padding-inline:0}.min-768\\:px-32{padding-inline:32px}.min-768\\:px-40{padding-inline:40px}.min-768\\:pt-0{padding-top:0}.min-768\\:pt-4{padding-top:4px}.min-768\\:pt-32{padding-top:32px}.min-768\\:pt-40{padding-top:40px}.min-768\\:pt-56{padding-top:56px}.min-768\\:pt-80{padding-top:80px}.min-768\\:pt-120{padding-top:120px}.min-768\\:pt-160{padding-top:160px}.min-768\\:pr-16{padding-right:16px}.min-768\\:pr-40{padding-right:40px}.min-768\\:pr-80{padding-right:80px}.min-768\\:pb-0{padding-bottom:0}.min-768\\:pb-40{padding-bottom:40px}.min-768\\:pl-40{padding-left:40px}.min-768\\:text-body-bold{letter-spacing:.2px;font-size:16px;font-weight:600;line-height:22px}.min-768\\:text-caption-bold{letter-spacing:.2px;font-size:12px;font-weight:600;line-height:16px}.min-768\\:text-compact{letter-spacing:.2px;font-size:14px;font-weight:456;line-height:20px}.min-768\\:text-feature-bold{letter-spacing:0;font-size:20px;font-weight:600;line-height:26px}.min-768\\:text-showcase{letter-spacing:-.6px;font-size:80px;font-weight:652;line-height:80px}.min-768\\:text-spotlight{letter-spacing:-.6px;font-size:60px;font-weight:652;line-height:60px}.min-768\\:text-title-1{letter-spacing:-.4px;font-size:44px;font-weight:652;line-height:48px}.min-768\\:text-title-2{letter-spacing:0;font-size:32px;font-weight:652;line-height:36px}.min-768\\:text-title-3{letter-spacing:0;font-size:24px;font-weight:652;line-height:30px}.min-768\\:text-\\[388px\\]\\/\\[388px\\]{font-size:388px;line-height:388px}.min-768\\:text-\\[18px\\]{font-size:18px}.min-768\\:leading-\\[24px\\]{--tw-leading:24px;line-height:24px}.min-768\\:whitespace-nowrap{white-space:nowrap}.min-768\\:drop-shadow-\\[0px_13\\.483px_44\\.944px_rgba\\(0\\,0\\,0\\,0\\.16\\)\\]{--tw-drop-shadow-size:drop-shadow(0px 13.483px 44.944px var(--tw-drop-shadow-color,#00000029));--tw-drop-shadow:var(--tw-drop-shadow-size);filter:var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)}.min-768\\:transition-\\[flex-grow\\]{transition-property:flex-grow;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.min-768\\:duration-200{--tw-duration:.2s;transition-duration:.2s}.min-768\\:ease-out{--tw-ease:var(--ease-out);transition-timing-function:var(--ease-out)}.min-768\\:\\[--grid-row-gap\\:40px\\]{--grid-row-gap:40px}.min-768\\:\\[--grid-row-gap\\:64px\\]{--grid-row-gap:64px}.min-768\\:\\[--grid-row-gap\\:120px\\]{--grid-row-gap:120px}.min-768\\:\\[clip-path\\:inset\\(0_round_32px\\)\\]{clip-path:inset(0 round 32px)}.min-768\\:focus-within\\:grow-\\[1\\.4\\]:focus-within{flex-grow:1.4}@media (min-width:1200px) and (hover:hover) and (pointer:fine){.min-768\\:hover\\:grow-\\[1\\.4\\]:hover{flex-grow:1.4}}}@media (min-width:840px){.min-840\\:col-span-3{grid-column:span 3/span 3}.min-840\\:block{display:block}.min-840\\:hidden{display:none}.min-840\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (min-width:980px){.min-\\[980px\\]\\:mx-0{margin-inline:0}.min-\\[980px\\]\\:hidden{display:none}.min-\\[980px\\]\\:w-auto{width:auto}.min-\\[980px\\]\\:shrink{flex-shrink:1}.min-\\[980px\\]\\:grow{flex-grow:1}.min-\\[980px\\]\\:basis-0{flex-basis:0}.min-\\[980px\\]\\:snap-none{scroll-snap-type:none}.min-\\[980px\\]\\:scroll-px-0{scroll-padding-inline:0}.min-\\[980px\\]\\:gap-y-0{row-gap:0}.min-\\[980px\\]\\:overflow-x-visible{overflow-x:visible}.min-\\[980px\\]\\:px-0{padding-inline:0}}@media (min-width:1024px){.min-1024\\:block{display:block}.min-1024\\:contents{display:contents}.min-1024\\:grid{display:grid}.min-1024\\:inline{display:inline}.min-1024\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.min-1024\\:grid-cols-\\[40px_160px_1fr_110px_140px\\]{grid-template-columns:40px 160px 1fr 110px 140px}.min-1024\\:items-center{align-items:center}.min-1024\\:justify-center{justify-content:center}.min-1024\\:gap-x-24{column-gap:24px}.min-1024\\:justify-self-end{justify-self:flex-end}.min-1024\\:pt-0{padding-top:0}}@media (min-width:1200px){.min-1200\\:relative{position:relative}.min-1200\\:static{position:static}.min-1200\\:sticky{position:sticky}.min-1200\\:-top-40{top:-40px}.min-1200\\:top-40{top:40px}.min-1200\\:top-120{top:120px}.min-1200\\:top-\\[100px\\]{top:100px}.min-1200\\:-right-40{right:-40px}.min-1200\\:right-auto{right:auto}.min-1200\\:bottom-0{bottom:0}.min-1200\\:-left-40{left:-40px}.min-1200\\:order-none{order:0}.min-1200\\:col-16{grid-column:16}.min-1200\\:col-\\[1\\/span_2\\]{grid-column:1/span 2}.min-1200\\:col-\\[1\\/span_4\\]{grid-column:1/span 4}.min-1200\\:col-\\[1\\/span_10\\]{grid-column:1/span 10}.min-1200\\:col-\\[2\\/span_2\\]{grid-column:2/span 2}.min-1200\\:col-\\[2\\/span_3\\]{grid-column:2/span 3}.min-1200\\:col-\\[2\\/span_5\\]{grid-column:2/span 5}.min-1200\\:col-\\[3\\/span_2\\]{grid-column:3/span 2}.min-1200\\:col-\\[3\\/span_6\\]{grid-column:3/span 6}.min-1200\\:col-\\[3\\/span_8\\]{grid-column:3/span 8}.min-1200\\:col-\\[3\\/span_10\\]{grid-column:3/span 10}.min-1200\\:col-\\[3\\/span_12\\]{grid-column:3/span 12}.min-1200\\:col-\\[4\\/span_2\\]{grid-column:4/span 2}.min-1200\\:col-\\[4\\/span_3\\]{grid-column:4/span 3}.min-1200\\:col-\\[4\\/span_10\\]{grid-column:4/span 10}.min-1200\\:col-\\[5\\/span_2\\]{grid-column:5/span 2}.min-1200\\:col-\\[5\\/span_8\\]{grid-column:5/span 8}.min-1200\\:col-\\[6\\/span_6\\]{grid-column:6/span 6}.min-1200\\:col-\\[7\\/span_2\\]{grid-column:7/span 2}.min-1200\\:col-\\[7\\/span_4\\]{grid-column:7/span 4}.min-1200\\:col-\\[9\\/span_6\\]{grid-column:9/span 6}.min-1200\\:col-\\[11\\/span_3\\]{grid-column:11/span 3}.min-1200\\:col-\\[11\\/span_6\\]{grid-column:11/span 6}.min-1200\\:col-\\[13\\/span_3\\]{grid-column:13/span 3}.min-1200\\:col-\\[13\\/span_4\\]{grid-column:13/span 4}.min-1200\\:col-\\[14\\/span_2\\]{grid-column:14/span 2}.min-1200\\:col-\\[14\\/span_3\\]{grid-column:14/span 3}.min-1200\\:col-\\[15\\/span_2\\]{grid-column:15/span 2}.min-1200\\:col-\\[var\\(--article-col\\,1\\/span_3\\)\\]{grid-column:var(--article-col,1/span 3)}.min-1200\\:col-\\[var\\(--article-col\\,1\\/span_8\\)\\]{grid-column:var(--article-col,1/span 8)}.min-1200\\:col-\\[var\\(--article-col\\,1\\/span_16\\)\\]{grid-column:var(--article-col,1/span 16)}.min-1200\\:col-\\[var\\(--article-col\\,2\\/span_14\\)\\]{grid-column:var(--article-col,2/span 14)}.min-1200\\:col-\\[var\\(--article-col\\,4\\/span_10\\)\\]{grid-column:var(--article-col,4/span 10)}.min-1200\\:col-\\[var\\(--article-col\\,5\\/span_8\\)\\]{grid-column:var(--article-col,5/span 8)}.min-1200\\:col-\\[var\\(--article-col\\,6\\/span_6\\)\\]{grid-column:var(--article-col,6/span 6)}.min-1200\\:col-\\[var\\(--article-col\\,9\\/span_8\\)\\]{grid-column:var(--article-col,9/span 8)}.min-1200\\:col-\\[var\\(--article-col\\,14\\/span_3\\)\\]{grid-column:var(--article-col,14/span 3)}.min-1200\\:col-span-3{grid-column:span 3/span 3}.min-1200\\:col-span-4{grid-column:span 4/span 4}.min-1200\\:col-span-5{grid-column:span 5/span 5}.min-1200\\:col-span-6{grid-column:span 6/span 6}.min-1200\\:col-span-7{grid-column:span 7/span 7}.min-1200\\:col-span-8{grid-column:span 8/span 8}.min-1200\\:col-span-10{grid-column:span 10/span 10}.min-1200\\:col-span-11{grid-column:span 11/span 11}.min-1200\\:col-span-12{grid-column:span 12/span 12}.min-1200\\:col-span-14{grid-column:span 14/span 14}.min-1200\\:col-span-16{grid-column:span 16/span 16}.min-1200\\:col-span-full{grid-column:1/-1}.min-1200\\:col-start-1{grid-column-start:1}.min-1200\\:col-start-2{grid-column-start:2}.min-1200\\:col-start-3{grid-column-start:3}.min-1200\\:col-start-4{grid-column-start:4}.min-1200\\:col-start-5{grid-column-start:5}.min-1200\\:col-start-7{grid-column-start:7}.min-1200\\:col-start-8{grid-column-start:8}.min-1200\\:col-start-9{grid-column-start:9}.min-1200\\:col-start-10{grid-column-start:10}.min-1200\\:col-start-12{grid-column-start:12}.min-1200\\:col-start-13{grid-column-start:13}.min-1200\\:col-start-15{grid-column-start:15}.min-1200\\:col-end-13{grid-column-end:13}.min-1200\\:row-1{grid-row:1}.min-1200\\:row-2{grid-row:2}.min-1200\\:row-\\[1\\/span_1\\]{grid-row:1/span 1}.min-1200\\:row-\\[var\\(--article-row\\)\\]{grid-row:var(--article-row)}.min-1200\\:row-\\[var\\(--glossary-row\\)\\]{grid-row:var(--glossary-row)}.min-1200\\:row-span-2{grid-row:span 2/span 2}.min-1200\\:row-span-full{grid-row:1/-1}.min-1200\\:row-start-1{grid-row-start:1}.min-1200\\:row-start-2{grid-row-start:2}.min-1200\\:row-start-3{grid-row-start:3}.min-1200\\:-mx-40{margin-inline:-40px}.min-1200\\:mx-0{margin-inline:0}.min-1200\\:mx-auto{margin-inline:auto}.min-1200\\:mt-0{margin-top:0}.min-1200\\:mt-8{margin-top:8px}.min-1200\\:mt-16{margin-top:16px}.min-1200\\:mt-40{margin-top:40px}.min-1200\\:mt-48{margin-top:48px}.min-1200\\:mt-80{margin-top:80px}.min-1200\\:mt-\\[26px\\]{margin-top:26px}.min-1200\\:mt-\\[96px\\]{margin-top:96px}.min-1200\\:mt-\\[168px\\]{margin-top:168px}.min-1200\\:mt-\\[240px\\]{margin-top:240px}.min-1200\\:mt-\\[calc\\(var\\(--spacing-section\\)\\*2\\)\\]{margin-top:calc(var(--spacing-section) * 2)}.min-1200\\:block{display:block}.min-1200\\:contents{display:contents}.min-1200\\:flex{display:flex}.min-1200\\:grid{display:grid}.min-1200\\:hidden{display:none}.min-1200\\:inline{display:inline}.min-1200\\:aspect-\\[1\\.77\\]{aspect-ratio:1.77}.min-1200\\:aspect-square{aspect-ratio:1}.min-1200\\:h-0{height:0}.min-1200\\:h-40{height:40px}.min-1200\\:h-\\[680px\\]{height:680px}.min-1200\\:h-\\[calc\\(100svh-240px\\)\\]{height:calc(100svh - 240px)}.min-1200\\:h-auto{height:auto}.min-1200\\:min-h-\\[max\\(720px\\,100svh\\)\\]{min-height:max(720px,100svh)}.min-1200\\:min-h-\\[max\\(720px\\,calc\\(100svh-var\\(--blog-nav-height\\)\\)\\)\\]{min-height:max(720px, calc(100svh - var(--blog-nav-height)))}.min-1200\\:min-h-\\[max\\(720px\\,calc\\(100svh-var\\(--blog-nav-height\\)-80px\\)\\)\\]{min-height:max(720px, calc(100svh - var(--blog-nav-height) - 80px))}.min-1200\\:min-h-\\[min\\(960px\\,calc\\(100svh-124px\\)\\)\\]{min-height:min(960px,100svh - 124px)}.min-1200\\:w-\\[calc\\(\\(100\\%-40px\\)\\/3\\)\\]{width:calc(33.3333% - 13.3333px)}.min-1200\\:w-\\[calc\\(\\(100\\%-60px\\)\\/4\\)\\]{width:calc(25% - 15px)}.min-1200\\:w-\\[min\\(1280px\\,80\\%\\)\\]{width:min(1280px,80%)}.min-1200\\:w-auto{width:auto}.min-1200\\:w-full{width:100%}.min-1200\\:max-w-\\[12ch\\]{max-width:12ch}.min-1200\\:max-w-\\[891px\\]{max-width:891px}.min-1200\\:max-w-\\[calc\\(37\\.5\\%-12\\.5px\\)\\]{max-width:calc(37.5% - 12.5px)}.min-1200\\:max-w-\\[calc\\(42\\.857\\%-11\\.43px\\)\\]{max-width:calc(42.857% - 11.43px)}.min-1200\\:max-w-\\[calc\\(50\\%-10px\\)\\]{max-width:calc(50% - 10px)}.min-1200\\:max-w-\\[calc\\(60\\%-8px\\)\\]{max-width:calc(60% - 8px)}.min-1200\\:max-w-\\[calc\\(75\\%-5px\\)\\]{max-width:calc(75% - 5px)}.min-1200\\:max-w-\\[calc\\(87\\.5\\%-2\\.5px\\)\\]{max-width:calc(87.5% - 2.5px)}.min-1200\\:max-w-full{max-width:100%}.min-1200\\:max-w-none{max-width:none}.min-1200\\:scroll-px-40{scroll-padding-inline:40px}.min-1200\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.min-1200\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.min-1200\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.min-1200\\:grid-cols-5{grid-template-columns:repeat(5,minmax(0,1fr))}.min-1200\\:grid-cols-6{grid-template-columns:repeat(6,minmax(0,1fr))}.min-1200\\:grid-cols-16{grid-template-columns:repeat(16,minmax(0,1fr))}.min-1200\\:grid-cols-\\[1fr_3fr\\]{grid-template-columns:1fr 3fr}.min-1200\\:grid-cols-\\[minmax\\(0\\,0\\.96fr\\)_minmax\\(0\\,1\\.04fr\\)\\]{grid-template-columns:minmax(0,.96fr) minmax(0,1.04fr)}.min-1200\\:grid-cols-\\[minmax\\(0\\,5fr\\)_minmax\\(0\\,9fr\\)\\]{grid-template-columns:minmax(0,5fr) minmax(0,9fr)}.min-1200\\:grid-cols-\\[repeat\\(12\\,minmax\\(0\\,1fr\\)\\)\\]{grid-template-columns:repeat(12,minmax(0,1fr))}.min-1200\\:grid-cols-\\[repeat\\(16\\,minmax\\(0\\,1fr\\)\\)\\]{grid-template-columns:repeat(16,minmax(0,1fr))}.min-1200\\:grid-cols-subgrid{grid-template-columns:subgrid}.min-1200\\:grid-rows-2{grid-template-rows:repeat(2,minmax(0,1fr))}.min-1200\\:grid-rows-\\[minmax\\(0\\,1fr\\)\\]{grid-template-rows:minmax(0,1fr)}.min-1200\\:flex-col{flex-direction:column}.min-1200\\:flex-row{flex-direction:row}.min-1200\\:flex-wrap{flex-wrap:wrap}.min-1200\\:items-start{align-items:flex-start}.min-1200\\:items-stretch{align-items:stretch}.min-1200\\:justify-between{justify-content:space-between}.min-1200\\:gap-x-16{column-gap:16px}.min-1200\\:gap-x-20{column-gap:20px}.min-1200\\:gap-x-64{column-gap:64px}.min-1200\\:gap-y-20{row-gap:20px}.min-1200\\:gap-y-40{row-gap:40px}.min-1200\\:gap-y-80{row-gap:80px}.min-1200\\:gap-y-120{row-gap:120px}.min-1200\\:gap-y-160{row-gap:160px}.min-1200\\:gap-y-\\[96px\\]{row-gap:96px}.min-1200\\:self-start{align-self:flex-start}.min-1200\\:self-stretch{align-self:stretch}.min-1200\\:overflow-visible{overflow:visible}.min-1200\\:p-40{padding:40px}.min-1200\\:px-0{padding-inline:0}.min-1200\\:px-40{padding-inline:40px}.min-1200\\:py-0{padding-block:0}.min-1200\\:py-80{padding-block:80px}.min-1200\\:pt-0{padding-top:0}.min-1200\\:pt-4{padding-top:4px}.min-1200\\:pt-8{padding-top:8px}.min-1200\\:pt-24{padding-top:24px}.min-1200\\:pt-40{padding-top:40px}.min-1200\\:pt-48{padding-top:48px}.min-1200\\:pt-120{padding-top:120px}.min-1200\\:pt-\\[13px\\]{padding-top:13px}.min-1200\\:pt-\\[58px\\]{padding-top:58px}.min-1200\\:pt-\\[240px\\]{padding-top:240px}.min-1200\\:pb-80{padding-bottom:80px}.min-1200\\:pb-120{padding-bottom:120px}.min-1200\\:pb-160{padding-bottom:160px}.min-1200\\:pb-\\[calc\\(var\\(--mk-hero-bottom\\)-40px\\)\\]{padding-bottom:calc(var(--mk-hero-bottom) - 40px)}.min-1200\\:text-left{text-align:left}.min-1200\\:text-showcase{letter-spacing:-.6px;font-size:80px;font-weight:652;line-height:80px}.min-1200\\:text-title-1{letter-spacing:-.4px;font-size:44px;font-weight:652;line-height:48px}.min-1200\\:opacity-0{opacity:0}.min-1200\\:\\[--grid-row-gap\\:40px\\]{--grid-row-gap:40px}.min-1200\\:\\[--grid-row-gap\\:80px\\]{--grid-row-gap:80px}.min-1200\\:\\[--grid-row-gap\\:120px\\]{--grid-row-gap:120px}.min-1200\\:\\[--grid-row-gap\\:160px\\]{--grid-row-gap:160px}.min-1200\\:\\[clip-path\\:inset\\(0_-40px_0_-40px_round_32px\\)\\]{clip-path:inset(0 -40px round 32px)}@media (min-width:1200px) and (hover:hover) and (pointer:fine){.min-1200\\:group-hover\\/copy\\:opacity-100:is(:where(.group\\/copy):hover *){opacity:1}}.min-1200\\:group-focus-visible\\/copy\\:opacity-100:is(:where(.group\\/copy):focus-visible *){opacity:1}.min-1200\\:after\\:content-\\[\\'_\\'\\]:after{--tw-content:" ";content:var(--tw-content)}}@media (min-width:1280px){.min-1280\\:\\[--container-x-padding\\:32px\\]{--container-x-padding:32px}}@media (min-width:1440px){.min-1440\\:absolute{position:absolute}.min-1440\\:top-0{top:0}.min-1440\\:left-\\[calc\\(100\\%\\+20px\\)\\]{left:calc(100% + 20px)}.min-1440\\:col-\\[3\\/span_3\\]{grid-column:3/span 3}.min-1440\\:col-\\[4\\/span_2\\]{grid-column:4/span 2}.min-1440\\:col-\\[6\\/span_2\\]{grid-column:6/span 2}.min-1440\\:col-\\[8\\/span_2\\]{grid-column:8/span 2}.min-1440\\:col-\\[12\\/span_3\\]{grid-column:12/span 3}.min-1440\\:col-span-2{grid-column:span 2/span 2}.min-1440\\:col-span-4{grid-column:span 4/span 4}.min-1440\\:col-span-5{grid-column:span 5/span 5}.min-1440\\:col-span-6{grid-column:span 6/span 6}.min-1440\\:col-span-7{grid-column:span 7/span 7}.min-1440\\:col-span-8{grid-column:span 8/span 8}.min-1440\\:col-span-10{grid-column:span 10/span 10}.min-1440\\:col-span-12{grid-column:span 12/span 12}.min-1440\\:col-span-16{grid-column:span 16/span 16}.min-1440\\:col-start-1{grid-column-start:1}.min-1440\\:col-start-3{grid-column-start:3}.min-1440\\:col-start-4{grid-column-start:4}.min-1440\\:col-start-5{grid-column-start:5}.min-1440\\:col-start-8{grid-column-start:8}.min-1440\\:col-start-9{grid-column-start:9}.min-1440\\:col-start-11{grid-column-start:11}.min-1440\\:col-start-13{grid-column-start:13}.min-1440\\:col-start-14{grid-column-start:14}.min-1440\\:h-0{height:0}.min-1440\\:w-\\[210px\\]{width:210px}.min-1440\\:w-\\[336px\\]{width:336px}.min-1440\\:grid-cols-\\[repeat\\(16\\,minmax\\(0\\,1fr\\)\\)\\]{grid-template-columns:repeat(16,minmax(0,1fr))}.min-1440\\:pt-0{padding-top:0}}@media (min-width:1536px){.min-1536\\:\\[--container-x-padding\\:80px\\]{--container-x-padding:80px}}@media (min-width:1728px){.min-1728\\:relative{position:relative}.min-1728\\:left-1\\/2{left:50%}.min-1728\\:col-span-8{grid-column:span 8/span 8}.min-1728\\:col-start-3{grid-column-start:3}.min-1728\\:mx-0{margin-inline:0}.min-1728\\:w-screen{width:100vw}.min-1728\\:-translate-x-1\\/2{--tw-translate-x:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}}@container not (min-width:600px){.\\@max-\\[600px\\]\\:hidden{display:none}.\\@max-\\[600px\\]\\:h-64{height:64px}.\\@max-\\[600px\\]\\:w-auto{width:auto}.\\@max-\\[600px\\]\\:flex-none{flex:none}.\\@max-\\[600px\\]\\:flex-col{flex-direction:column}.\\@max-\\[600px\\]\\:flex-row{flex-direction:row}.\\@max-\\[600px\\]\\:flex-wrap{flex-wrap:wrap}.\\@max-\\[600px\\]\\:items-baseline{align-items:baseline}.\\@max-\\[600px\\]\\:justify-start{justify-content:flex-start}.\\@max-\\[600px\\]\\:gap-x-8{column-gap:8px}.\\@max-\\[600px\\]\\:gap-x-\\[18px\\]{column-gap:18px}.\\@max-\\[600px\\]\\:gap-y-\\[10px\\]{row-gap:10px}.\\@max-\\[600px\\]\\:pt-12{padding-top:12px}.\\@max-\\[600px\\]\\:pr-0{padding-right:0}.\\@max-\\[600px\\]\\:pb-\\[6px\\]{padding-bottom:6px}.\\@max-\\[600px\\]\\:text-left{text-align:left}.\\@max-\\[600px\\]\\:\\[--label-w\\:0px\\]{--label-w:0px}}@container (min-width:600px){.\\@min-\\[600px\\]\\:block{display:block}.\\@min-\\[600px\\]\\:hidden{display:none}.\\@min-\\[600px\\]\\:flex-row{flex-direction:row}.\\@min-\\[600px\\]\\:gap-x-16{column-gap:16px}}@container (min-width:760px){.\\@min-\\[760px\\]\\:gap-x-24{column-gap:24px}}@container (min-width:901px){.\\@min-\\[901px\\]\\:gap-x-64{column-gap:64px}}.rtl\\:pr-36:where(:is(:lang(ae),:lang(ar),:lang(arc),:lang(bcc),:lang(bqi),:lang(ckb),:lang(dv),:lang(fa),:lang(glk),:lang(he),:lang(ku),:lang(mzn),:lang(nqo),:lang(pnb),:lang(ps),:lang(sd),:lang(ug),:lang(ur),:lang(yi)),[dir=rtl],[dir=rtl] *){padding-right:36px}.data-state-open\\:animate-in[data-state=open],.data-state-delayed-open\\:animate-in[data-state=delayed-open]{animation:enter var(--tw-in-duration,.1s) var(--tw-in-easing,ease-out)}.data-state-closed\\:animate-out[data-state=closed]{animation:exit var(--tw-out-duration,.1s) var(--tw-out-easing,ease-out)}.\\[\\&_a\\]\\:w-full a{width:100%}.\\[\\&_p\\:last-child\\]\\:pb-20 p:last-child{padding-bottom:20px}.\\[\\&_p\\:not\\(\\:last-child\\)\\]\\:pb-4 p:not(:last-child){padding-bottom:4px}.\\[\\&_strong\\]\\:text-body-bold strong{letter-spacing:.2px;font-size:16px;font-weight:600;line-height:22px}.\\[\\&_ul\\]\\:list-disc ul{list-style-type:disc}.\\[\\&_ul\\]\\:ps-28 ul{padding-inline-start:28px}.\\[\\&_ul\\:last-child\\]\\:pb-20 ul:last-child{padding-bottom:20px}.\\[\\&_ul\\:not\\(\\:last-child\\)\\]\\:pb-4 ul:not(:last-child){padding-bottom:4px}.\\[\\&\\:\\:-webkit-scrollbar\\]\\:hidden::-webkit-scrollbar{display:none}.\\[\\&\\:\\:-webkit-search-cancel-button\\]\\:hidden::-webkit-search-cancel-button{display:none}.\\[\\&\\>\\*\\]\\:col-start-1>*{grid-column-start:1}.\\[\\&\\>\\*\\]\\:row-start-1>*{grid-row-start:1}.\\[\\&\\>\\*\\]\\:w-full>*{width:100%}.\\[\\&\\>\\*\\:not\\(h2\\)\\]\\:max-w-\\[344px\\]>:not(h2){max-width:344px}.\\[\\&\\>button\\]\\:w-full>button{width:100%}.\\[\\&\\>li\\:nth-child\\(n\\+9\\)\\]\\:hidden>li:nth-child(n+9){display:none}@media (min-width:1024px){.min-1024\\:\\[\\&\\>li\\:nth-child\\(n\\+9\\)\\]\\:block>li:nth-child(n+9){display:block}}.\\[\\&\\>ol\\]\\:w-auto>ol,.\\[\\&\\>span\\]\\:w-auto>span{width:auto}.\\[\\&\\>svg\\]\\:size-20>svg{width:20px;height:20px}.\\[\\&\\>svg\\]\\:size-24>svg{width:24px;height:24px}.\\[\\&\\>svg\\]\\:size-full>svg{width:100%;height:100%}.\\[\\&\\>svg\\]\\:h-28>svg{height:28px}.\\[\\&\\>svg\\]\\:h-full>svg{height:100%}.\\[\\&\\>svg\\]\\:w-auto>svg{width:auto}.\\[\\&\\>svg\\]\\:max-w-\\[164px\\]>svg{max-width:164px}.\\[\\&\\>svg\\]\\:object-contain>svg{object-fit:contain}@media (min-width:768px){.min-768\\:\\[\\&\\>svg\\]\\:max-w-\\[328px\\]>svg{max-width:328px}}.\\[\\&\\>ul\\]\\:w-auto>ul{width:auto}[data-radix-collection-item=""][data-state=open] .\\[\\[data-radix-collection-item\\=\\'\\'\\]\\[data-state\\=\\'open\\'\\]_\\&\\]\\:rotate-180{rotate:180deg}[data-radix-collection-item=""][data-state=open] .\\[\\[data-radix-collection-item\\=\\'\\'\\]\\[data-state\\=\\'open\\'\\]_\\&\\]\\:opacity-0{opacity:0}[data-radix-collection-item=""][data-state=open] .\\[\\[data-radix-collection-item\\=\\'\\'\\]\\[data-state\\=\\'open\\'\\]_\\&\\]\\:opacity-100{opacity:1}li .\\[li_\\&\\]\\:mt-16{margin-top:16px}}@keyframes enter{0%{opacity:var(--tw-enter-opacity,1);translate:var(--tw-enter-translate-x,0) var(--tw-enter-translate-y,0);scale:var(--tw-enter-scale,1)}}@keyframes exit{to{opacity:var(--tw-exit-opacity,1);translate:var(--tw-exit-translate-x,0) var(--tw-exit-translate-y,0);scale:var(--tw-exit-scale,1)}}@keyframes flash{0%,to{opacity:0}5%{opacity:.5}}@keyframes pulse{0%,to{opacity:1}50%{opacity:.4}}@keyframes fade-out{0%{opacity:1}to{opacity:0}}@keyframes wiggle{0%,to{transform:none}25%,75%{transform:translate(4px)}50%{transform:translate(-4px)}}html[data-blog-search-covers-page] body>:not([role=dialog]){visibility:hidden}:root{--blog-page-background:var(--blog-page-color,var(--color-background-primary));--mk-hero-title-size-sm:44px;--mk-hero-title-leading-sm:48px;--mk-hero-title-weight-sm:652;--mk-hero-title-tracking-sm:-.4px;--mk-hero-title-size-md:60px;--mk-hero-title-leading-md:60px;--mk-hero-title-weight-md:652;--mk-hero-title-tracking-md:-.6px;--mk-hero-title-size-lg:80px;--mk-hero-title-leading-lg:80px;--mk-hero-title-weight-lg:652;--mk-hero-title-tracking-lg:-.6px;--mk-section-title-size-sm:32px;--mk-section-title-leading-sm:36px;--mk-section-title-weight-sm:652;--mk-section-title-tracking-sm:0px;--mk-section-title-size-md:44px;--mk-section-title-leading-md:48px;--mk-section-title-weight-md:652;--mk-section-title-tracking-md:-.4px;--mk-section-title-size-lg:44px;--mk-section-title-leading-lg:48px;--mk-section-title-weight-lg:652;--mk-section-title-tracking-lg:-.4px;--mk-cta-title-size-sm:32px;--mk-cta-title-leading-sm:36px;--mk-cta-title-weight-sm:652;--mk-cta-title-tracking-sm:0px;--mk-cta-title-size-md:44px;--mk-cta-title-leading-md:48px;--mk-cta-title-weight-md:652;--mk-cta-title-tracking-md:-.4px;--mk-cta-title-size-lg:60px;--mk-cta-title-leading-lg:60px;--mk-cta-title-weight-lg:652;--mk-cta-title-tracking-lg:-.6px;--mk-card-title-size-sm:20px;--mk-card-title-leading-sm:26px;--mk-card-title-weight-sm:600;--mk-card-title-tracking-sm:0px;--mk-card-title-size-md:24px;--mk-card-title-leading-md:30px;--mk-card-title-weight-md:652;--mk-card-title-tracking-md:0px;--mk-card-title-size-lg:24px;--mk-card-title-leading-lg:30px;--mk-card-title-weight-lg:652;--mk-card-title-tracking-lg:0px;--mk-hero-subtitle-size-sm:20px;--mk-hero-subtitle-leading-sm:26px;--mk-hero-subtitle-weight-sm:440;--mk-hero-subtitle-tracking-sm:0px;--mk-hero-subtitle-size-md:20px;--mk-hero-subtitle-leading-md:26px;--mk-hero-subtitle-weight-md:440;--mk-hero-subtitle-tracking-md:0px;--mk-hero-subtitle-size-lg:20px;--mk-hero-subtitle-leading-lg:26px;--mk-hero-subtitle-weight-lg:440;--mk-hero-subtitle-tracking-lg:0px;--mk-section-subtitle-size-sm:16px;--mk-section-subtitle-leading-sm:22px;--mk-section-subtitle-weight-sm:456;--mk-section-subtitle-tracking-sm:.2px;--mk-section-subtitle-size-md:16px;--mk-section-subtitle-leading-md:22px;--mk-section-subtitle-weight-md:456;--mk-section-subtitle-tracking-md:.2px;--mk-section-subtitle-size-lg:16px;--mk-section-subtitle-leading-lg:22px;--mk-section-subtitle-weight-lg:456;--mk-section-subtitle-tracking-lg:.2px;--mk-hero-top-sm:128px;--mk-hero-top-md:160px;--mk-hero-top-lg:200px;--mk-hero-bottom-sm:40px;--mk-hero-bottom-md:64px;--mk-hero-bottom-lg:80px;--mk-hero-heading-sm:24px;--mk-hero-heading-md:32px;--mk-hero-heading-lg:40px;--mk-cta-row-sm:40px;--mk-cta-row-md:64px;--mk-cta-row-lg:64px;--mk-cta-heading-sm:20px;--mk-cta-heading-md:32px;--mk-cta-heading-lg:32px;--mk-section-sm:80px;--mk-section-md:120px;--mk-section-lg:160px;--mk-section-content-sm:40px;--mk-section-content-md:64px;--mk-section-content-lg:80px;--mk-heading-sm:20px;--mk-heading-md:20px;--mk-heading-lg:20px;--mk-final-cta-sm:128px;--mk-final-cta-md:160px;--mk-final-cta-lg:200px;--mk-card-radius:24px;--mk-hero-title-size:var(--mk-hero-title-size-sm);--mk-hero-title-leading:var(--mk-hero-title-leading-sm);--mk-hero-title-weight:var(--mk-hero-title-weight-sm);--mk-hero-title-tracking:var(--mk-hero-title-tracking-sm);--mk-section-title-size:var(--mk-section-title-size-sm);--mk-section-title-leading:var(--mk-section-title-leading-sm);--mk-section-title-weight:var(--mk-section-title-weight-sm);--mk-section-title-tracking:var(--mk-section-title-tracking-sm);--mk-cta-title-size:var(--mk-cta-title-size-sm);--mk-cta-title-leading:var(--mk-cta-title-leading-sm);--mk-cta-title-weight:var(--mk-cta-title-weight-sm);--mk-cta-title-tracking:var(--mk-cta-title-tracking-sm);--mk-card-title-size:var(--mk-card-title-size-sm);--mk-card-title-leading:var(--mk-card-title-leading-sm);--mk-card-title-weight:var(--mk-card-title-weight-sm);--mk-card-title-tracking:var(--mk-card-title-tracking-sm);--mk-hero-subtitle-size:var(--mk-hero-subtitle-size-sm);--mk-hero-subtitle-leading:var(--mk-hero-subtitle-leading-sm);--mk-hero-subtitle-weight:var(--mk-hero-subtitle-weight-sm);--mk-hero-subtitle-tracking:var(--mk-hero-subtitle-tracking-sm);--mk-section-subtitle-size:var(--mk-section-subtitle-size-sm);--mk-section-subtitle-leading:var(--mk-section-subtitle-leading-sm);--mk-section-subtitle-weight:var(--mk-section-subtitle-weight-sm);--mk-section-subtitle-tracking:var(--mk-section-subtitle-tracking-sm);--mk-hero-top:var(--mk-hero-top-sm);--mk-hero-bottom:var(--mk-hero-bottom-sm);--mk-hero-heading:var(--mk-hero-heading-sm);--mk-cta-row:var(--mk-cta-row-sm);--mk-cta-heading:var(--mk-cta-heading-sm);--mk-section:var(--mk-section-sm);--mk-section-content:var(--mk-section-content-sm);--mk-heading:var(--mk-heading-sm);--mk-final-cta:var(--mk-final-cta-sm)}@media (min-width:768px){:root{--mk-hero-title-size:var(--mk-hero-title-size-md);--mk-hero-title-leading:var(--mk-hero-title-leading-md);--mk-hero-title-weight:var(--mk-hero-title-weight-md);--mk-hero-title-tracking:var(--mk-hero-title-tracking-md);--mk-section-title-size:var(--mk-section-title-size-md);--mk-section-title-leading:var(--mk-section-title-leading-md);--mk-section-title-weight:var(--mk-section-title-weight-md);--mk-section-title-tracking:var(--mk-section-title-tracking-md);--mk-cta-title-size:var(--mk-cta-title-size-md);--mk-cta-title-leading:var(--mk-cta-title-leading-md);--mk-cta-title-weight:var(--mk-cta-title-weight-md);--mk-cta-title-tracking:var(--mk-cta-title-tracking-md);--mk-card-title-size:var(--mk-card-title-size-md);--mk-card-title-leading:var(--mk-card-title-leading-md);--mk-card-title-weight:var(--mk-card-title-weight-md);--mk-card-title-tracking:var(--mk-card-title-tracking-md);--mk-hero-subtitle-size:var(--mk-hero-subtitle-size-md);--mk-hero-subtitle-leading:var(--mk-hero-subtitle-leading-md);--mk-hero-subtitle-weight:var(--mk-hero-subtitle-weight-md);--mk-hero-subtitle-tracking:var(--mk-hero-subtitle-tracking-md);--mk-section-subtitle-size:var(--mk-section-subtitle-size-md);--mk-section-subtitle-leading:var(--mk-section-subtitle-leading-md);--mk-section-subtitle-weight:var(--mk-section-subtitle-weight-md);--mk-section-subtitle-tracking:var(--mk-section-subtitle-tracking-md);--mk-hero-top:var(--mk-hero-top-md);--mk-hero-bottom:var(--mk-hero-bottom-md);--mk-hero-heading:var(--mk-hero-heading-md);--mk-cta-row:var(--mk-cta-row-md);--mk-cta-heading:var(--mk-cta-heading-md);--mk-section:var(--mk-section-md);--mk-section-content:var(--mk-section-content-md);--mk-heading:var(--mk-heading-md);--mk-final-cta:var(--mk-final-cta-md)}}@media (min-width:1200px){:root{--mk-hero-title-size:var(--mk-hero-title-size-lg);--mk-hero-title-leading:var(--mk-hero-title-leading-lg);--mk-hero-title-weight:var(--mk-hero-title-weight-lg);--mk-hero-title-tracking:var(--mk-hero-title-tracking-lg);--mk-section-title-size:var(--mk-section-title-size-lg);--mk-section-title-leading:var(--mk-section-title-leading-lg);--mk-section-title-weight:var(--mk-section-title-weight-lg);--mk-section-title-tracking:var(--mk-section-title-tracking-lg);--mk-cta-title-size:var(--mk-cta-title-size-lg);--mk-cta-title-leading:var(--mk-cta-title-leading-lg);--mk-cta-title-weight:var(--mk-cta-title-weight-lg);--mk-cta-title-tracking:var(--mk-cta-title-tracking-lg);--mk-card-title-size:var(--mk-card-title-size-lg);--mk-card-title-leading:var(--mk-card-title-leading-lg);--mk-card-title-weight:var(--mk-card-title-weight-lg);--mk-card-title-tracking:var(--mk-card-title-tracking-lg);--mk-hero-subtitle-size:var(--mk-hero-subtitle-size-lg);--mk-hero-subtitle-leading:var(--mk-hero-subtitle-leading-lg);--mk-hero-subtitle-weight:var(--mk-hero-subtitle-weight-lg);--mk-hero-subtitle-tracking:var(--mk-hero-subtitle-tracking-lg);--mk-section-subtitle-size:var(--mk-section-subtitle-size-lg);--mk-section-subtitle-leading:var(--mk-section-subtitle-leading-lg);--mk-section-subtitle-weight:var(--mk-section-subtitle-weight-lg);--mk-section-subtitle-tracking:var(--mk-section-subtitle-tracking-lg);--mk-hero-top:var(--mk-hero-top-lg);--mk-hero-bottom:var(--mk-hero-bottom-lg);--mk-hero-heading:var(--mk-hero-heading-lg);--mk-cta-row:var(--mk-cta-row-lg);--mk-cta-heading:var(--mk-cta-heading-lg);--mk-section:var(--mk-section-lg);--mk-section-content:var(--mk-section-content-lg);--mk-heading:var(--mk-heading-lg);--mk-final-cta:var(--mk-final-cta-lg)}}@property --tw-content{syntax:"*";inherits:false;initial-value:""}@property --tw-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-shadow-color{syntax:"*";inherits:false}@property --tw-shadow-alpha{syntax:"<percentage>";inherits:false;initial-value:100%}@property --tw-inset-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-inset-shadow-color{syntax:"*";inherits:false}@property --tw-inset-shadow-alpha{syntax:"<percentage>";inherits:false;initial-value:100%}@property --tw-ring-color{syntax:"*";inherits:false}@property --tw-ring-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-inset-ring-color{syntax:"*";inherits:false}@property --tw-inset-ring-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-ring-inset{syntax:"*";inherits:false}@property --tw-ring-offset-width{syntax:"<length>";inherits:false;initial-value:0}@property --tw-ring-offset-color{syntax:"*";inherits:false;initial-value:#fff}@property --tw-ring-offset-shadow{syntax:"*";inherits:false;initial-value:0 0 #0000}@property --tw-translate-x{syntax:"*";inherits:false;initial-value:0}@property --tw-translate-y{syntax:"*";inherits:false;initial-value:0}@property --tw-translate-z{syntax:"*";inherits:false;initial-value:0}@property --tw-scale-x{syntax:"*";inherits:false;initial-value:1}@property --tw-scale-y{syntax:"*";inherits:false;initial-value:1}@property --tw-scale-z{syntax:"*";inherits:false;initial-value:1}@property --tw-rotate-x{syntax:"*";inherits:false}@property --tw-rotate-y{syntax:"*";inherits:false}@property --tw-rotate-z{syntax:"*";inherits:false}@property --tw-skew-x{syntax:"*";inherits:false}@property --tw-skew-y{syntax:"*";inherits:false}@property --tw-scroll-snap-strictness{syntax:"*";inherits:false;initial-value:proximity}@property --tw-border-style{syntax:"*";inherits:false;initial-value:solid}@property --tw-gradient-position{syntax:"*";inherits:false}@property --tw-gradient-from{syntax:"<color>";inherits:false;initial-value:#0000}@property --tw-gradient-via{syntax:"<color>";inherits:false;initial-value:#0000}@property --tw-gradient-to{syntax:"<color>";inherits:false;initial-value:#0000}@property --tw-gradient-stops{syntax:"*";inherits:false}@property --tw-gradient-via-stops{syntax:"*";inherits:false}@property --tw-gradient-from-position{syntax:"<length-percentage>";inherits:false;initial-value:0%}@property --tw-gradient-via-position{syntax:"<length-percentage>";inherits:false;initial-value:50%}@property --tw-gradient-to-position{syntax:"<length-percentage>";inherits:false;initial-value:100%}@property --tw-leading{syntax:"*";inherits:false}@property --tw-font-weight{syntax:"*";inherits:false}@property --tw-tracking{syntax:"*";inherits:false}@property --tw-ordinal{syntax:"*";inherits:false}@property --tw-slashed-zero{syntax:"*";inherits:false}@property --tw-numeric-figure{syntax:"*";inherits:false}@property --tw-numeric-spacing{syntax:"*";inherits:false}@property --tw-numeric-fraction{syntax:"*";inherits:false}@property --tw-outline-style{syntax:"*";inherits:false;initial-value:solid}@property --tw-blur{syntax:"*";inherits:false}@property --tw-brightness{syntax:"*";inherits:false}@property --tw-contrast{syntax:"*";inherits:false}@property --tw-grayscale{syntax:"*";inherits:false}@property --tw-hue-rotate{syntax:"*";inherits:false}@property --tw-invert{syntax:"*";inherits:false}@property --tw-opacity{syntax:"*";inherits:false}@property --tw-saturate{syntax:"*";inherits:false}@property --tw-sepia{syntax:"*";inherits:false}@property --tw-drop-shadow{syntax:"*";inherits:false}@property --tw-drop-shadow-color{syntax:"*";inherits:false}@property --tw-drop-shadow-alpha{syntax:"<percentage>";inherits:false;initial-value:100%}@property --tw-drop-shadow-size{syntax:"*";inherits:false}@property --tw-backdrop-blur{syntax:"*";inherits:false}@property --tw-backdrop-brightness{syntax:"*";inherits:false}@property --tw-backdrop-contrast{syntax:"*";inherits:false}@property --tw-backdrop-grayscale{syntax:"*";inherits:false}@property --tw-backdrop-hue-rotate{syntax:"*";inherits:false}@property --tw-backdrop-invert{syntax:"*";inherits:false}@property --tw-backdrop-opacity{syntax:"*";inherits:false}@property --tw-backdrop-saturate{syntax:"*";inherits:false}@property --tw-backdrop-sepia{syntax:"*";inherits:false}@property --tw-duration{syntax:"*";inherits:false}@property --tw-ease{syntax:"*";inherits:false}

</style><meta name="next-size-adjust" content=""/><title>Kern \u2014 UI &amp; UX design inspiration for mobile &amp; web apps</title><meta name="description" content="Save hours of UI &amp; UX research with our library of over 600,000 fully searchable mobile &amp; web app screenshots."/><link rel="manifest" href="/assets/static/manifest.webmanifest"/><link rel="canonical" href="https://kern.auxlo.xyz/"/><link rel="alternate" type="text/markdown" href="/"/><meta property="og:title" content="Kern \u2014 UI &amp; UX design inspiration for mobile &amp; web apps"/><meta property="og:description" content="Save hours of UI &amp; UX research with our library of over 600,000 fully searchable mobile &amp; web app screenshots."/><meta property="og:url" content="https://kern.auxlo.xyz/"/><meta property="og:site_name" content="Kern"/><meta property="og:locale" content="en_US"/><meta property="og:type" content="website"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="Kern \u2014 UI &amp; UX design inspiration for mobile &amp; web apps"/><meta name="twitter:description" content="Save hours of UI &amp; UX research with our library of over 600,000 fully searchable mobile &amp; web app screenshots."/><link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%201200%201200%22%3E%3Cpath%20d%3D%22M0%2C1200C0%2C800%2C0%2C400%2C0%2C0C400%2C0%2C800%2C0%2C1200%2C0c0%2C400%2C0%2C800%2C0%2C1200c-400%2C0-800%2C0-1200%2C0Z%22%20fill%3D%22%23FEFEFE%22%2F%3E%3Cg%20fill%3D%22%23000000%22%3E%3Cpath%20d%3D%22M264%2C871c-.1-86.2-.2-172.4-.3-258.5c0-32.8-.1-65.5%2C0-98.3c0-20.5-1.5-41.8%2C2.3-62.1c11.9-64.7%2C65.8-118.7%2C129.9-131.9c28.1-5.8%2C58.6-3.4%2C87.1-3.2c.1%2C106.7%2C.2%2C213.5%2C.3%2C320.2c0%2C27.5%2C0%2C55%2C0%2C82.6c.1%2C21.4%2C1.7%2C43.8-4.2%2C64.7c-7%2C24.8-22.5%2C46-42.8%2C61.6c-33.9%2C26-66.2%2C25-106.7%2C25c-21.9-.1-43.7-.1-65.6-.1Z%22%2F%3E%3Cpath%20d%3D%22M952%2C871c-35.7%2C.1-71.4%2C.2-107.1%2C.3c-30.7%2C.1-61.2%2C1-91.6-3.6C659%2C853.4%2C569.1%2C791%2C520.2%2C709.3c-12.8-21.5-32.7-63.9-19.4-88.4c12.9-23.9%2C59.3-17.1%2C82.6-17.1c32.7-.1%2C65.4-.1%2C98.1-.1c28.6-.1%2C55.4-1%2C83.5%2C4.8c125.4%2C26%2C187.3%2C141.8%2C187%2C262.5Z%22%2F%3E%3Cpath%20d%3D%22M951%2C317C910.4%2C433.3%2C819.9%2C538.6%2C694.7%2C562.6c-33.3%2C6.3-66.3%2C5.7-100%2C5.6c-32.9-.1-65.8-.1-98.7-.2c-.2-27%2C.8-52.4%2C8.1-78.6c24.1-87.2%2C102.5-153%2C190.4-169c31.8-5.9%2C65.6-3.5%2C97.8-3.5c52.9%2C0%2C105.8%2C.1%2C158.7%2C.1Z%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E" type="image/svg+xml"/><link rel="apple-touch-icon" href="/assets/static/images/apple-touch-icon.png"/></head><body class="text-text-primary"><div hidden=""><!--$--><!--/$--></div><header class="KHjLKa_header sticky top-0 z-[9999] h-0" data-scrolled="false" data-mobile-open="false"><nav aria-label="Primary navigation" class="KHjLKa_primaryNav relative z-10 hidden flex-col justify-center min-768:flex"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] relative z-10"><div class="col-span-5 col-start-1 flex items-center gap-x-32 min-1200:col-span-6 min-1200:col-start-2 min-1440:col-start-3"><a class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center px-12" href="https://kern.auxlo.xyz/"><svg width="700" height="565" viewBox="258 312 700 565" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="block h-24 w-auto text-text-primary"><title>Kern</title><path d="M264,871c-.1-86.2-.2-172.4-.3-258.5c0-32.8-.1-65.5,0-98.3c0-20.5-1.5-41.8,2.3-62.1c11.9-64.7,65.8-118.7,129.9-131.9c28.1-5.8,58.6-3.4,87.1-3.2c.1,106.7,.2,213.5,.3,320.2c0,27.5,0,55,0,82.6c.1,21.4,1.7,43.8-4.2,64.7c-7,24.8-22.5,46-42.8,61.6c-33.9,26-66.2,25-106.7,25c-21.9-.1-43.7-.1-65.6-.1Z"/><path d="M952,871c-35.7,.1-71.4,.2-107.1,.3c-30.7,.1-61.2,1-91.6-3.6C659,853.4,569.1,791,520.2,709.3c-12.8-21.5-32.7-63.9-19.4-88.4c12.9-23.9,59.3-17.1,82.6-17.1c32.7-.1,65.4-.1,98.1-.1c28.6-.1,55.4-1,83.5,4.8c125.4,26,187.3,141.8,187,262.5Z"/><path d="M951,317C910.4,433.3,819.9,538.6,694.7,562.6c-33.3,6.3-66.3,5.7-100,5.6c-32.9-.1-65.8-.1-98.7-.2c-.2-27,.8-52.4,8.1-78.6c24.1-87.2,102.5-153,190.4-169c31.8-5.9,65.6-3.5,97.8-3.5c52.9,0,105.8,.1,158.7,.1Z"/></svg></a><div class="flex items-center gap-x-24"><a href="/docs" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center px-12 text-body-bold transition-colors! duration-150 ease-out hover:text-text-secondary text-text-primary">MCP</a><a class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center px-12 text-body-bold transition-colors! duration-150 ease-out hover:text-text-secondary text-text-primary" href="/">Customers</a><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center px-12 text-body-bold transition-colors! duration-150 ease-out hover:text-text-secondary text-text-primary">Pricing</a></div></div><div class="relative col-span-3 col-start-6 flex items-center justify-end min-1200:col-span-8 min-1200:col-start-8 min-1440:col-span-6 min-1440:col-start-9"><div aria-hidden="true" inert="" class="pointer-events-none invisible absolute right-0 whitespace-nowrap"><a href="/" tabindex="-1" class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-inverse text-text-inverse hover:bg-background-inverse-hover active:bg-background-inverse-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out"><span class="flex items-center justify-center gap-x-8"><span class="truncate">Join for free</span></span></a></div><div class="flex items-center gap-x-24" style="transform:none"><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center justify-center px-12 text-text-primary transition-colors hover:text-text-secondary" target="_blank" rel="noreferrer"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.98749 2.99072C9.98749 2.99072 16.2384 2.99059 17.7917 3.41461C18.2159 3.52967 18.6028 3.75385 18.9136 4.06464C19.2243 4.37539 19.4482 4.76203 19.5633 5.18616C19.9874 6.75209 20 10 20 10C20 10.0085 19.9993 13.2627 19.5764 14.8141C19.4614 15.2383 19.2374 15.6249 18.9267 15.9357C18.6159 16.2465 18.2291 16.4706 17.8049 16.5857C16.2512 17.0094 10 17.0093 10 17.0093C10 17.0093 3.74879 17.0094 2.19543 16.5854C1.77125 16.4703 1.38439 16.2461 1.07361 15.9354C0.762877 15.6246 0.538951 15.238 0.423889 14.8138C0.000693942 13.25 7.25361e-07 10.0085 0 10C0 10 0.000134266 6.75211 0.411072 5.19867C0.526127 4.77455 0.750062 4.3879 1.06079 4.07715C1.37158 3.76636 1.75843 3.54218 2.18262 3.42712C3.73501 3.00344 9.97744 2.99074 9.98749 2.99072ZM7.99774 13.0038L13.1836 10L7.99744 6.99615L7.99774 13.0038Z" fill="currentColor"></path></svg><span class="sr-only">Visit Kern on YouTube</span></a><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center justify-center px-12 text-text-primary transition-colors hover:text-text-secondary" target="_blank" rel="noreferrer"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.6279 7.1123L15.1758 2H17.9365L11.9062 8.77734L19 18H13.4453L9.09473 12.4062L4.11719 18H1.35547L7.80566 10.751L1 2H6.69531L10.6279 7.1123ZM14.207 16.375H15.7363L5.86426 3.53906H4.22363L14.207 16.375Z" fill="currentColor"></path></svg><span class="sr-only">Follow Kern on X</span></a><span aria-hidden="true" class="h-28 w-px shrink-0 bg-border-secondary"></span><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] text-body-bold text-text-primary transition-colors! duration-150 ease-out hover:text-text-secondary -mx-16 flex h-44 items-center px-16 KHjLKa_loggedOutOnly">Log in</a><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] text-body-bold text-text-primary transition-colors! duration-150 ease-out hover:text-text-secondary -mx-16 flex h-44 items-center px-16 KHjLKa_loggedInOnly">Open Kern</a></div></div></div></nav><nav aria-label="Mobile navigation" class="KHjLKa_mobileNav relative z-10 min-768:hidden"><div class="KHjLKa_mobileBar relative z-10 flex items-center justify-between px-20"><a class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] -mx-12 flex h-44 items-center px-12" href="https://kern.auxlo.xyz/"><svg width="700" height="565" viewBox="258 312 700 565" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="block h-24 w-auto text-text-primary"><title>Kern</title><path d="M264,871c-.1-86.2-.2-172.4-.3-258.5c0-32.8-.1-65.5,0-98.3c0-20.5-1.5-41.8,2.3-62.1c11.9-64.7,65.8-118.7,129.9-131.9c28.1-5.8,58.6-3.4,87.1-3.2c.1,106.7,.2,213.5,.3,320.2c0,27.5,0,55,0,82.6c.1,21.4,1.7,43.8-4.2,64.7c-7,24.8-22.5,46-42.8,61.6c-33.9,26-66.2,25-106.7,25c-21.9-.1-43.7-.1-65.6-.1Z"/><path d="M952,871c-35.7,.1-71.4,.2-107.1,.3c-30.7,.1-61.2,1-91.6-3.6C659,853.4,569.1,791,520.2,709.3c-12.8-21.5-32.7-63.9-19.4-88.4c12.9-23.9,59.3-17.1,82.6-17.1c32.7-.1,65.4-.1,98.1-.1c28.6-.1,55.4-1,83.5,4.8c125.4,26,187.3,141.8,187,262.5Z"/><path d="M951,317C910.4,433.3,819.9,538.6,694.7,562.6c-33.3,6.3-66.3,5.7-100,5.6c-32.9-.1-65.8-.1-98.7-.2c-.2-27,.8-52.4,8.1-78.6c24.1-87.2,102.5-153,190.4-169c31.8-5.9,65.6-3.5,97.8-3.5c52.9,0,105.8,.1,158.7,.1Z"/></svg></a><div class="relative flex items-center"><button type="button" aria-expanded="false" aria-controls="mobile-nav-menu" aria-label="Open menu" class="flex size-36 items-center justify-center rounded-12 text-text-primary focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)]"><span aria-hidden="true" class="relative block size-28"><span class="absolute left-4 top-[13px] h-[2px] w-[20px] rounded-full bg-current"></span><span class="absolute left-4 top-[13px] h-[2px] w-[20px] rounded-full bg-current"></span></span></button></div></div></nav></header><div class="relative isolate bg-background-inverse"><main class="relative z-[2] -mb-32 overflow-clip rounded-b-32 bg-background-primary"><section id="hero-text-animation" class="flex min-h-[min(720px,calc(100svh-80px))] flex-col justify-center bg-background-primary pt-hero-top pb-hero-bottom min-768:min-h-[min(820px,calc(100svh-124px))] min-1200:min-h-[min(960px,calc(100svh-124px))]"><style>
        @keyframes hero-slot-open {
          from { width: var(--slot-closed); }
          to { width: var(--slot-open); }
        }
        /* Pulls a slot up against the one before it \u2014 see \`.hero-slot + .hero-slot\` below. */
        @keyframes hero-slot-cluster {
          from { margin-left: 0; }
          to { margin-left: calc(var(--icon-cluster-gap) - 2 * var(--icon-gap)); }
        }
        @keyframes hero-slot-in {
          0% { opacity: 0; transform: translateX(-50%) scale(0.72); filter: blur(7px); }
          45% { opacity: 1; transform: translateX(-50%) scale(1.02); filter: blur(0); }
          68% { transform: translateX(-50%) scale(0.995); }
          85% { transform: translateX(-50%) scale(1.001); }
          100% { opacity: 1; transform: translateX(-50%) scale(1); filter: blur(0); }
        }
        .hero-line {
          display: block;
        }
        .hero-slot {
          position: relative;
          display: inline-block;
          height: 0;
          width: var(--slot-closed);
          animation: hero-slot-open 260ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        /*
         * Each slot carries a gap on *both* sides, so two adjacent slots put two of them between
         * their icons. That reads fine when slots are separated by words, but the moment they sit
         * next to each other the pair looks twice as far apart as it should.
         *
         * This closes that back up to a single \`--icon-cluster-gap\`: the negative margin cancels
         * both facing gaps and re-adds one. It runs as a second animation on the same timing as
         * the slot's own opening (a single inline \`animation-delay\` applies to both), so it eases
         * in alongside the width rather than being a constant offset \u2014 the resting, pre-icon line
         * stays spaced exactly as its copy would be.
         */
        .hero-slot + .hero-slot {
          animation:
            hero-slot-open 260ms cubic-bezier(0.16, 1, 0.3, 1) both,
            hero-slot-cluster 260ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .hero-slot-inner {
          position: absolute;
          left: 50%;
          bottom: calc(-1 * var(--icon-drop));
          width: var(--icon-size);
          height: var(--icon-size);
          transform: translateX(-50%);
          animation: hero-slot-in 440ms ease-out both;
        }
        .hero-icon-button {
          position: relative;
          display: block;
          width: 100%;
          height: 100%;
          padding: 0;
          border: 0;
          border-radius: 20%;
          background: transparent;
          color: inherit;
          cursor: pointer;
        }
        .hero-icon-button:focus-visible {
          outline: 2px solid currentColor;
          outline-offset: 4px;
        }
        /* Motion owns both swap directions now (see \`ICON_VARIANTS\`); this only stacks the icon
           layers on top of each other so they can cross past each other in place. */
        .hero-icon-layer {
          position: absolute;
          inset: 0;
          display: block;
          border-radius: 30%;
        }
        /* The same inset border every app icon gets on kern.com
           (lib/apps/app-logo/AppLogo.tsx's \`after:shadow-logo-inset\`, applied unconditionally \u2014
           its own \`border\` prop defaults to \`true\`), reproduced verbatim rather than only on
           icons whose source art needs it \u2014 via \`var(--shadow-logo-inset)\` (app/globals.css's own
           token for this exact value) rather than the literal, so it stays in sync with the token
           and resolves correctly if dark mode is ever wired up. */
        .hero-icon-layer::after {
          content: '';
          position: absolute;
          inset: 0;
          border-radius: 30%;
          box-shadow: var(--shadow-logo-inset);
          pointer-events: none;
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-slot, .hero-slot-inner {
            animation: none;
          }
          .hero-slot {
            width: var(--slot-open);
          }
        }
      </style><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] [--grid-row-gap:40px] min-768:[--grid-row-gap:64px]"><div class="col-span-6 flex flex-col items-center gap-y-hero-heading text-center min-768:col-span-6 min-768:col-start-2 min-1200:col-span-12 min-1200:col-start-3 min-1440:col-span-10 min-1440:col-start-4"><h1 id="hero-title" style="--icon-size:0.85em;--icon-drop:0.075em;--icon-gap:0.2em;--icon-cluster-gap:0.12em;--slot-closed:0.194em;--slot-open:calc(var(--icon-size) + 2 * var(--icon-gap))" class="flex flex-col type-hero-title text-[length:min(var(--mk-hero-title-size),calc((100vw-40px)/9.5))]! leading-none! text-balance text-text-primary"><span class="hero-line _2bEqkq_heroTitleLine">Where<span class="hero-slot" style="animation-delay:1400ms"><span class="hero-slot-inner" style="animation-delay:1490ms"><button type="button" class="hero-icon-button" aria-label="Show next icon"><span class="hero-icon-layer" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/airbnb.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/arc-search.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/coinbase.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/dropbox.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/fuse.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/hbo-max.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/luma.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/notion.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/pinterest.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/shopify.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/strava.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/uglycash.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/perplexity.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/loom.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/cursor.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/grok-bot.png"/></span></button></span></span>teams</span><span class="hero-line _2bEqkq_heroTitleLine _2bEqkq_heroTitleLineSecond">and agents<span class="hero-slot" style="animation-delay:1460ms"><span class="hero-slot-inner" style="animation-delay:1550ms"><button type="button" class="hero-icon-button" aria-label="Show next icon"><span class="hero-icon-layer" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/duolingo.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/any-distance.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/bond.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/cosmos.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/mailchimp.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/retro.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/snapchat.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/threads.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/wise.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/paypal.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/grok.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/abode.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/cleo.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/the-outsiders.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/claude.png"/></span></button></span></span>find</span><span class="hero-line _2bEqkq_heroTitleLine _2bEqkq_heroTitleLineThird">designs<span class="hero-slot" style="animation-delay:1520ms"><span class="hero-slot-inner" style="animation-delay:1610ms"><button type="button" class="hero-icon-button" aria-label="Show next icon"><span class="hero-icon-layer" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/headspace.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/chatgpt.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/cash-app.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/linear.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/nike.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/phantom.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/origin.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/shop.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/spotify.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/twitch.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/yubo.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/granola.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/apple-wallet.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/peloton.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/one-year.png"/></span><span class="hero-icon-layer" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="pointer-events-none rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 1200px) 68px, (min-width: 768px) 48px, 34px" src="/assets/images/hero-app-icons/x-chat.png"/></span></button></span></span>that work.</span></h1><p class="_2bEqkq_heroSupportingReveal w-full max-w-[400px] type-hero-subtitle text-balance text-text-secondary min-768:w-auto min-768:max-w-[100%]">The design reference library for apps and sites.<!-- --> <br class="hidden min-768:inline"/>Over 600,000 shipped screens, new every week.</p></div><div id="hero-cta" class="_2bEqkq_heroSupportingReveal col-span-4 col-start-2 flex flex-col items-center min-768:col-start-3 min-1200:col-start-7"><div class="flex items-center justify-center gap-x-8"><a class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-inverse text-text-inverse hover:bg-background-inverse-hover active:bg-background-inverse-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out" href="/"><span class="flex items-center justify-center gap-x-8"><span class="truncate">Join for free</span></span></a><a class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-tertiary text-text-primary hover:bg-background-tertiary-hover active:bg-background-tertiary-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out" href="/"><span class="flex items-center justify-center gap-x-8"><span class="truncate">See plans</span><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" class="shrink-0"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path></svg></span></a></div></div></div></section><section class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] bg-background-primary py-80 min-1200:grid-cols-[repeat(16,minmax(0,1fr))]" style="--grid-row-gap:40px"><p class="col-span-6 text-center text-compact text-text-secondary min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 min-1440:col-span-12 min-1440:col-start-3">Trusted by teams and agents at</p><div class="col-span-6 min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 min-1440:col-span-12 min-1440:col-start-3"><div class="grid w-full place-items-center"><div class="flex w-full gap-10 justify-center gap-24 min-768:gap-48" style="grid-area:1 / 1"><div style="opacity:1;filter:blur(0px);transform:none"><svg xmlns="http://www.w3.org/2000/svg" width="80" height="28" viewBox="0 0 80 28" fill="currentColor" class="text-text-secondary" style="height:28px;width:80px"><path d="M 14.444 21.186 L 12.316 22.63 L 12.316 22.731 L 19.054 22.731 L 19.054 22.63 L 16.926 21.186 L 16.926 6.545 L 19.054 5.101 L 19.054 5 L 12.316 5 L 12.316 5.101 L 14.444 6.545 L 14.444 12.979 L 6.11 12.979 L 6.11 6.545 L 8.238 5.101 L 8.238 5 L 1.5 5 L 1.5 5.101 L 3.628 6.545 L 3.628 21.186 L 1.5 22.63 L 1.5 22.731 L 8.238 22.731 L 8.238 22.63 L 6.11 21.186 L 6.11 14.094 L 14.444 14.094 Z M 23.841 22.985 C 25.184 22.985 26.526 22.199 27.464 21.11 L 27.464 22.731 L 31.719 22.731 L 31.719 22.63 L 29.794 21.135 L 29.794 13.891 C 29.794 11.434 28.072 10.218 25.311 10.218 C 23.867 10.218 21.891 10.699 20.624 11.206 L 20.624 14.347 L 20.726 14.347 C 22.246 12.27 23.689 11.231 25.133 11.231 C 26.577 11.231 27.464 12.244 27.464 14.144 L 27.464 15.411 L 24.323 16.145 C 21.486 16.779 20.219 17.893 20.219 19.641 C 20.219 21.566 21.79 22.985 23.841 22.985 Z M 24.652 21.363 C 23.512 21.363 22.676 20.528 22.676 19.388 C 22.676 18.248 23.436 17.336 24.931 17.007 L 27.464 16.424 L 27.464 20.224 C 26.4 20.983 25.463 21.363 24.652 21.363 Z M 41.699 12.852 L 46.765 23.086 L 47.221 23.086 L 52.186 12.118 L 53.706 10.623 L 53.706 10.522 L 49.07 10.522 L 49.07 10.598 L 50.996 11.991 L 47.576 19.514 L 43.827 11.991 L 45.702 10.598 L 45.702 10.522 L 41.75 10.522 C 39.344 10.522 37.748 11.257 36.481 12.7 L 36.481 10.345 L 32.226 11.333 L 32.226 11.459 L 34.151 12.574 L 34.151 21.135 L 32.226 22.63 L 32.226 22.731 L 38.913 22.731 L 38.913 22.63 L 36.481 21.135 L 36.481 13.891 C 37.368 12.903 38.432 12.447 39.546 12.447 C 40.256 12.447 40.914 12.548 41.699 12.852 Z M 59.203 22.985 C 61.533 22.985 62.8 21.541 64.117 20.122 L 63.483 19.54 C 62.192 20.756 61.204 21.287 59.912 21.287 C 57.43 21.287 55.58 19.008 55.58 15.816 L 64.041 15.816 L 64.041 15.436 C 64.041 12.447 62.268 10.218 59.355 10.218 C 56.112 10.218 53.453 13.131 53.453 16.728 C 53.453 20.35 55.986 22.985 59.203 22.985 Z M 61.508 14.727 L 55.656 14.727 C 55.96 12.523 57.354 11.257 58.949 11.257 C 60.545 11.257 61.533 12.396 61.533 14.22 C 61.533 14.448 61.533 14.626 61.508 14.727 Z M 65.839 12.118 L 71.083 22.579 L 67.283 28 L 70.145 28 L 76.529 12.118 L 78.048 10.623 L 78.048 10.522 L 73.413 10.522 L 73.413 10.598 L 75.363 11.991 L 72.197 19.666 L 68.347 11.991 L 70.221 10.598 L 70.221 10.522 L 64.218 10.522 L 64.218 10.623 Z"></path></svg></div><div style="opacity:1;filter:blur(0px);transform:none"><svg xmlns="http://www.w3.org/2000/svg" width="66" height="28" viewBox="0 0 66 28" fill="currentColor" class="text-text-secondary" style="height:28px;width:66px"><path d="M 7.315 18.284 C 7.539 18.898 7.882 19.461 8.325 19.941 C 8.757 20.4 9.267 20.751 9.857 20.994 C 10.447 21.238 11.088 21.36 11.781 21.36 C 12.432 21.364 13.078 21.235 13.677 20.98 C 14.259 20.733 14.785 20.37 15.222 19.913 C 15.671 19.44 16.02 18.881 16.247 18.27 C 16.491 17.633 16.612 16.921 16.612 16.135 L 16.612 4 L 19.562 4 L 19.562 23.663 L 16.64 23.663 L 16.64 21.837 C 15.988 22.527 15.198 23.073 14.322 23.438 C 13.41 23.817 12.43 24.008 11.442 24 C 10.437 24.008 9.441 23.822 8.507 23.452 C 7.621 23.102 6.817 22.571 6.147 21.893 C 5.467 21.195 4.933 20.369 4.575 19.463 C 4.192 18.518 4 17.466 4 16.303 L 4 4 L 6.95 4 L 6.95 16.135 C 6.95 16.921 7.071 17.638 7.315 18.284 Z M 24.65 4 L 24.65 11.163 C 25.306 10.507 26.077 9.978 26.925 9.603 C 27.81 9.214 28.767 9.018 29.734 9.028 C 30.783 9.028 31.766 9.225 32.684 9.618 C 33.575 9.994 34.385 10.537 35.071 11.219 C 35.753 11.905 36.297 12.716 36.672 13.607 C 37.065 14.524 37.262 15.498 37.262 16.528 C 37.262 17.558 37.065 18.528 36.672 19.435 C 36.294 20.321 35.751 21.127 35.071 21.809 C 34.385 22.491 33.574 23.034 32.683 23.41 C 31.75 23.806 30.746 24.007 29.733 24 C 28.762 24.008 27.801 23.812 26.911 23.424 C 26.057 23.052 25.28 22.523 24.621 21.865 L 24.621 23.663 L 21.813 23.663 L 21.813 4 Z M 24.973 18.466 C 25.225 19.066 25.577 19.59 26.026 20.039 C 26.476 20.489 27 20.845 27.599 21.107 C 28.199 21.369 28.844 21.5 29.537 21.5 C 30.211 21.5 30.848 21.369 31.447 21.107 C 32.031 20.855 32.561 20.493 33.007 20.039 C 33.451 19.583 33.808 19.05 34.06 18.466 C 34.325 17.854 34.458 17.194 34.453 16.528 C 34.458 15.857 34.324 15.193 34.06 14.576 C 33.81 13.986 33.453 13.448 33.006 12.989 C 32.566 12.539 32.046 12.189 31.447 11.935 C 30.842 11.681 30.193 11.552 29.537 11.556 C 28.863 11.556 28.227 11.683 27.627 11.936 C 27.039 12.181 26.505 12.539 26.054 12.989 C 25.6 13.445 25.238 13.984 24.987 14.576 C 24.723 15.193 24.589 15.857 24.593 16.528 C 24.593 17.221 24.72 17.868 24.973 18.466 Z M 38.859 13.635 C 39.233 12.736 39.749 11.945 40.403 11.261 C 41.777 9.836 43.677 9.038 45.656 9.056 C 46.686 9.056 47.641 9.244 48.522 9.618 C 49.379 9.977 50.153 10.508 50.797 11.178 C 51.444 11.859 51.95 12.66 52.286 13.537 C 52.641 14.445 52.819 15.433 52.819 16.5 L 52.819 17.427 L 41.162 17.427 C 41.342 18.556 41.914 19.585 42.777 20.334 C 43.199 20.7 43.676 20.985 44.21 21.191 C 44.743 21.397 45.31 21.501 45.91 21.501 C 47.613 21.501 48.99 20.798 50.038 19.393 L 52.089 20.91 C 51.393 21.852 50.49 22.621 49.449 23.157 C 48.399 23.7 47.22 23.972 45.909 23.972 C 44.885 23.98 43.869 23.789 42.918 23.41 C 42.016 23.052 41.195 22.517 40.502 21.837 C 39.815 21.158 39.267 20.352 38.887 19.464 C 38.493 18.555 38.297 17.567 38.297 16.5 C 38.297 15.489 38.484 14.534 38.859 13.635 Z M 42.805 12.525 C 42.009 13.19 41.48 14.075 41.218 15.18 L 49.954 15.18 C 49.711 14.075 49.191 13.19 48.395 12.525 C 47.599 11.861 46.668 11.528 45.6 11.528 C 44.533 11.528 43.601 11.861 42.805 12.525 Z M 58.127 12.848 C 57.527 13.504 57.227 14.393 57.227 15.517 L 57.227 23.663 L 54.391 23.663 L 54.391 9.337 L 57.2 9.337 L 57.2 11.107 C 57.555 10.527 58.019 10.067 58.59 9.73 C 59.161 9.393 59.84 9.225 60.627 9.225 L 61.61 9.225 L 61.61 11.865 L 60.43 11.865 C 59.494 11.865 58.726 12.193 58.127 12.848 Z"></path></svg></div><div style="opacity:1;filter:blur(0px);transform:none"><svg xmlns="http://www.w3.org/2000/svg" width="94" height="28" viewBox="0 0 94 28" fill="currentColor" class="text-text-secondary" style="height:28px;width:94px"><path d="M 14.856 0 C 7.202 0 1 6.268 1 14 C 1 21.732 7.202 28 14.856 28 C 22.519 28 28.721 21.732 28.721 14 C 28.721 6.269 22.519 0 14.856 0 Z M 21.216 20.192 C 21.098 20.389 20.906 20.531 20.683 20.586 C 20.459 20.64 20.223 20.602 20.028 20.481 C 16.774 18.473 12.673 18.019 7.849 19.132 C 7.381 19.236 6.917 18.943 6.811 18.475 C 6.709 18.006 7.001 17.542 7.467 17.43 C 12.747 16.212 17.272 16.736 20.925 18.992 C 21.333 19.246 21.462 19.78 21.215 20.192 Z M 22.909 16.38 C 22.762 16.627 22.521 16.804 22.242 16.872 C 21.962 16.94 21.667 16.892 21.423 16.74 C 17.703 14.427 12.017 13.757 7.617 15.108 C 7.052 15.248 6.477 14.921 6.309 14.364 C 6.14 13.807 6.438 13.216 6.986 13.02 C 12.016 11.476 18.276 12.224 22.56 14.879 C 23.067 15.195 23.225 15.867 22.91 16.379 Z M 23.059 12.41 C 18.592 9.73 11.219 9.484 6.952 10.79 C 6.272 11.001 5.542 10.61 5.334 9.919 C 5.127 9.23 5.511 8.502 6.197 8.285 C 11.095 6.784 19.24 7.075 24.378 10.158 C 25.001 10.528 25.2 11.331 24.835 11.952 C 24.662 12.25 24.376 12.466 24.042 12.553 C 23.708 12.639 23.354 12.587 23.058 12.41 Z M 38.708 12.924 C 36.317 12.348 35.893 11.944 35.893 11.093 C 35.893 10.29 36.641 9.749 37.753 9.749 C 38.833 9.749 39.903 10.159 41.024 11.005 C 41.057 11.03 41.099 11.041 41.14 11.034 C 41.183 11.027 41.222 11.004 41.248 10.969 L 42.411 9.305 C 42.462 9.238 42.451 9.143 42.386 9.09 C 41.049 8.008 39.546 7.481 37.786 7.481 C 35.204 7.481 33.394 9.048 33.394 11.289 C 33.394 13.692 34.955 14.543 37.645 15.2 C 39.937 15.733 40.327 16.179 40.327 16.977 C 40.327 17.861 39.547 18.412 38.284 18.412 C 36.89 18.412 35.744 17.935 34.474 16.822 C 34.442 16.795 34.4 16.781 34.358 16.783 C 34.316 16.786 34.277 16.806 34.25 16.838 L 32.938 18.413 C 32.888 18.48 32.888 18.577 32.955 18.633 C 34.441 19.971 36.259 20.677 38.235 20.677 C 41.015 20.677 42.817 19.14 42.817 16.762 C 42.817 14.754 41.63 13.642 38.717 12.926 L 38.707 12.924 Z M 49.118 10.54 C 47.906 10.54 46.918 11.02 46.097 12.004 L 46.097 10.897 C 46.098 10.856 46.083 10.816 46.055 10.786 C 46.027 10.756 45.988 10.739 45.947 10.738 L 43.805 10.738 C 43.763 10.737 43.722 10.754 43.693 10.784 C 43.663 10.814 43.647 10.855 43.648 10.897 L 43.648 23.2 C 43.648 23.287 43.714 23.359 43.805 23.359 L 45.947 23.359 C 46.03 23.359 46.097 23.287 46.097 23.2 L 46.097 19.317 C 46.919 20.241 47.907 20.694 49.119 20.694 C 51.36 20.694 53.627 18.95 53.627 15.617 C 53.635 12.283 51.36 10.539 49.119 10.539 Z M 51.136 15.618 C 51.136 17.315 50.098 18.5 48.62 18.5 C 47.151 18.5 46.047 17.261 46.047 15.618 C 46.047 13.974 47.151 12.736 48.621 12.736 C 50.073 12.736 51.136 13.948 51.136 15.618 Z M 59.446 10.54 C 56.557 10.54 54.299 12.786 54.299 15.654 C 54.299 18.492 56.541 20.714 59.413 20.714 C 62.311 20.714 64.577 18.475 64.577 15.618 C 64.577 12.771 62.327 10.54 59.447 10.54 Z M 59.446 18.516 C 57.91 18.516 56.756 17.269 56.756 15.616 C 56.756 13.957 57.869 12.753 59.413 12.753 C 60.957 12.753 62.128 13.999 62.128 15.653 C 62.128 17.313 60.998 18.516 59.446 18.516 Z M 70.746 10.738 L 68.388 10.738 L 68.388 8.302 C 68.389 8.26 68.372 8.219 68.343 8.189 C 68.313 8.16 68.272 8.143 68.23 8.144 L 66.088 8.144 C 66.001 8.145 65.931 8.215 65.93 8.302 L 65.93 10.738 L 64.9 10.738 C 64.818 10.738 64.751 10.809 64.751 10.897 L 64.751 12.757 C 64.751 12.844 64.818 12.916 64.901 12.916 L 65.931 12.916 L 65.931 17.729 C 65.931 19.674 66.893 20.659 68.786 20.659 C 69.55 20.659 70.189 20.499 70.786 20.155 C 70.837 20.128 70.869 20.076 70.87 20.018 L 70.87 18.246 C 70.868 18.192 70.84 18.142 70.795 18.112 C 70.747 18.083 70.688 18.08 70.638 18.105 C 70.252 18.309 69.821 18.415 69.384 18.412 C 68.694 18.412 68.388 18.096 68.388 17.39 L 68.388 12.916 L 70.745 12.916 C 70.787 12.917 70.828 12.9 70.858 12.871 C 70.887 12.841 70.904 12.8 70.903 12.758 L 70.903 10.898 C 70.904 10.856 70.888 10.815 70.858 10.784 C 70.828 10.754 70.787 10.737 70.745 10.738 Z M 78.964 10.748 L 78.964 10.448 C 78.964 9.568 79.296 9.176 80.044 9.176 C 80.492 9.176 80.849 9.266 81.256 9.401 C 81.306 9.417 81.356 9.409 81.396 9.379 C 81.438 9.349 81.463 9.301 81.463 9.25 L 81.463 7.426 C 81.464 7.355 81.416 7.292 81.347 7.274 C 80.772 7.096 80.173 7.009 79.571 7.016 C 77.595 7.016 76.541 8.142 76.541 10.27 L 76.541 10.728 L 75.511 10.728 C 75.424 10.73 75.354 10.8 75.353 10.887 L 75.353 12.757 C 75.353 12.844 75.428 12.916 75.511 12.916 L 76.541 12.916 L 76.541 20.339 C 76.541 20.427 76.615 20.499 76.698 20.499 L 78.84 20.499 C 78.882 20.5 78.923 20.483 78.953 20.453 C 78.983 20.422 78.999 20.381 78.998 20.339 L 78.998 12.916 L 80.998 12.916 L 84.07 20.339 C 83.721 21.118 83.373 21.273 82.908 21.273 C 82.534 21.273 82.136 21.16 81.729 20.934 C 81.69 20.914 81.646 20.91 81.604 20.922 C 81.563 20.937 81.531 20.967 81.514 21.007 L 80.783 22.617 C 80.752 22.693 80.779 22.78 80.849 22.823 C 81.613 23.238 82.293 23.415 83.14 23.415 C 84.726 23.415 85.598 22.67 86.37 20.667 L 90.08 10.964 C 90.103 10.917 90.1 10.861 90.073 10.816 C 90.041 10.774 89.992 10.749 89.94 10.748 L 87.706 10.748 C 87.639 10.749 87.58 10.792 87.557 10.855 L 85.274 17.447 L 82.775 10.85 C 82.751 10.788 82.691 10.748 82.625 10.748 L 78.965 10.748 Z M 74.199 10.738 L 72.057 10.738 C 71.97 10.739 71.9 10.81 71.899 10.897 L 71.899 20.339 C 71.899 20.427 71.974 20.499 72.057 20.499 L 74.2 20.499 C 74.242 20.5 74.283 20.483 74.313 20.453 C 74.343 20.422 74.359 20.381 74.358 20.339 L 74.358 10.897 C 74.359 10.855 74.342 10.814 74.313 10.784 C 74.283 10.754 74.242 10.737 74.2 10.738 Z M 73.145 6.438 C 72.29 6.438 71.6 7.132 71.6 7.99 C 71.6 8.848 72.29 9.543 73.145 9.543 C 73.991 9.543 74.68 8.848 74.68 7.99 C 74.68 7.132 73.991 6.438 73.145 6.438 Z M 91.915 13.774 C 91.512 13.773 91.127 13.612 90.843 13.326 C 90.56 13.04 90.402 12.653 90.405 12.25 C 90.405 11.415 91.077 10.72 91.924 10.72 C 92.771 10.72 93.434 11.408 93.434 12.242 C 93.434 13.077 92.762 13.774 91.916 13.774 Z M 91.924 10.871 C 91.559 10.87 91.21 11.016 90.954 11.276 C 90.698 11.535 90.557 11.887 90.562 12.251 C 90.562 13.01 91.144 13.622 91.916 13.622 C 92.688 13.622 93.277 13.002 93.277 12.242 C 93.277 11.482 92.696 10.871 91.924 10.871 Z M 92.256 12.399 L 92.688 13.002 L 92.322 13.002 L 91.94 12.448 L 91.608 12.448 L 91.608 13.002 L 91.309 13.002 L 91.309 11.402 L 92.015 11.402 C 92.38 11.402 92.629 11.593 92.629 11.912 C 92.629 12.175 92.48 12.335 92.256 12.399 Z M 92.006 11.677 L 91.608 11.677 L 91.608 12.182 L 92.007 12.182 C 92.197 12.182 92.314 12.086 92.314 11.93 C 92.314 11.765 92.198 11.677 92.007 11.677 Z"></path></svg></div><div style="opacity:1;filter:blur(0px);transform:none"><svg xmlns="http://www.w3.org/2000/svg" width="88" height="28" viewBox="0 0 88 28" fill="currentColor" class="text-text-secondary" style="height:28px;width:88px"><g transform="translate(4 5)"><path d="M 0 0 L 80 0 L 80 18 L 0 18 Z" fill="transparent"></path><path d="M 1 0.969 L 6.306 0.969 L 10.321 16.491 L 14.316 0.969 L 19.622 0.969 L 19.622 16.782 L 16.938 16.782 L 16.938 1.28 L 12.86 16.78 L 7.762 16.78 L 3.684 1.28 L 3.684 16.78 L 1 16.78 Z M 26.537 17.032 C 25.413 17.032 24.435 16.782 23.603 16.282 C 22.777 15.789 22.112 15.066 21.689 14.202 C 21.245 13.314 21.023 12.302 21.023 11.164 C 21.023 10.027 21.245 9.014 21.689 8.126 C 22.12 7.266 22.793 6.55 23.624 6.066 C 24.456 5.567 25.427 5.317 26.537 5.317 C 27.633 5.317 28.59 5.56 29.408 6.046 C 30.234 6.511 30.901 7.214 31.322 8.064 C 31.78 8.938 32.009 9.95 32.009 11.102 C 32.009 11.365 31.989 11.642 31.947 11.934 L 23.665 11.934 C 23.763 13.002 24.068 13.814 24.581 14.368 C 25.094 14.923 25.753 15.2 26.558 15.2 C 27.251 15.2 27.799 15.055 28.201 14.764 C 28.604 14.472 28.909 14.042 29.117 13.474 L 31.759 13.474 C 31.413 14.653 30.789 15.54 29.887 16.137 C 28.985 16.733 27.868 17.032 26.537 17.032 Z M 29.346 10.124 C 29.304 9.527 29.158 9.007 28.909 8.564 C 28.686 8.133 28.347 7.773 27.931 7.523 C 27.529 7.273 27.064 7.148 26.537 7.148 C 25.76 7.148 25.122 7.398 24.623 7.898 C 24.137 8.397 23.825 9.138 23.686 10.124 Z M 38.05 16.782 C 37.342 16.782 36.711 16.664 36.156 16.428 C 35.625 16.211 35.169 15.842 34.846 15.367 C 34.526 14.881 34.366 14.285 34.366 13.577 L 34.366 7.482 L 32.162 7.482 L 32.162 5.567 L 34.368 5.567 L 34.368 2.904 L 36.968 2.904 L 36.968 5.567 L 39.632 5.567 L 39.632 7.481 L 36.969 7.481 L 36.969 13.453 C 36.969 13.966 37.094 14.327 37.343 14.535 C 37.593 14.743 37.974 14.847 38.488 14.847 L 39.674 14.847 L 39.674 16.782 Z M 44.34 17.032 C 43.667 17.04 43.003 16.883 42.405 16.574 C 41.834 16.266 41.354 15.814 41.011 15.263 C 40.675 14.697 40.502 14.048 40.512 13.39 C 40.512 12.586 40.734 11.948 41.178 11.476 C 41.644 10.999 42.224 10.648 42.863 10.456 C 43.609 10.233 44.376 10.086 45.152 10.02 L 48.127 9.708 L 48.127 9.52 C 48.127 9.076 48.037 8.674 47.857 8.314 C 47.694 7.957 47.425 7.659 47.087 7.46 C 46.74 7.252 46.317 7.148 45.817 7.148 C 45.152 7.148 44.617 7.322 44.216 7.668 C 43.836 7.985 43.585 8.429 43.508 8.917 L 40.887 8.917 C 40.97 8.182 41.227 7.544 41.657 7.003 C 42.1 6.462 42.676 6.046 43.383 5.754 C 44.105 5.463 44.916 5.317 45.818 5.317 C 46.928 5.317 47.85 5.512 48.585 5.9 C 49.32 6.288 49.861 6.809 50.208 7.46 C 50.555 8.112 50.728 8.834 50.728 9.624 L 50.728 16.782 L 48.148 16.782 L 48.148 14.556 C 47.93 15.045 47.643 15.501 47.295 15.908 C 46.957 16.268 46.545 16.552 46.088 16.74 C 45.617 16.934 45.034 17.032 44.34 17.032 Z M 43.155 13.39 C 43.155 13.806 43.251 14.167 43.445 14.472 C 43.64 14.764 43.904 14.992 44.236 15.159 C 44.569 15.311 44.936 15.388 45.339 15.388 C 45.936 15.388 46.442 15.242 46.858 14.951 C 47.288 14.646 47.608 14.243 47.815 13.744 C 48.03 13.194 48.135 12.607 48.127 12.017 L 48.127 11.351 L 46.109 11.559 C 45.485 11.629 44.972 11.719 44.569 11.829 C 44.198 11.917 43.855 12.096 43.571 12.35 C 43.293 12.586 43.155 12.933 43.155 13.39 Z M 52.51 0.969 L 55.11 0.969 L 55.11 16.782 L 52.51 16.782 Z M 60.699 17.032 C 60.026 17.04 59.362 16.883 58.764 16.574 C 58.193 16.266 57.713 15.814 57.37 15.263 C 57.034 14.697 56.861 14.049 56.87 13.39 C 56.87 12.586 57.092 11.948 57.536 11.476 C 58.003 10.999 58.583 10.648 59.222 10.456 C 59.968 10.233 60.734 10.086 61.51 10.02 L 64.486 9.708 L 64.486 9.52 C 64.486 9.076 64.396 8.674 64.216 8.314 C 64.053 7.957 63.784 7.659 63.446 7.46 C 63.099 7.252 62.676 7.148 62.176 7.148 C 61.51 7.148 60.976 7.322 60.574 7.668 C 60.194 7.985 59.944 8.428 59.867 8.917 L 57.245 8.917 C 57.328 8.182 57.585 7.544 58.015 7.003 C 58.459 6.462 59.035 6.046 59.742 5.754 C 60.463 5.463 61.274 5.317 62.176 5.317 C 63.286 5.317 64.208 5.512 64.944 5.9 C 65.679 6.288 66.22 6.809 66.566 7.46 C 66.913 8.112 67.086 8.834 67.086 9.624 L 67.086 16.782 L 64.506 16.782 L 64.506 14.556 C 64.288 15.045 64.001 15.501 63.653 15.908 C 63.315 16.268 62.904 16.552 62.447 16.74 C 61.975 16.934 61.392 17.032 60.699 17.032 Z M 59.512 13.39 C 59.512 13.806 59.609 14.167 59.803 14.472 C 59.997 14.764 60.261 14.992 60.593 15.159 C 60.927 15.311 61.294 15.388 61.697 15.388 C 62.293 15.388 62.799 15.242 63.216 14.951 C 63.644 14.648 63.976 14.23 64.173 13.744 C 64.388 13.194 64.494 12.607 64.485 12.017 L 64.485 11.351 L 62.467 11.559 C 61.842 11.629 61.329 11.719 60.927 11.829 C 60.556 11.917 60.213 12.096 59.928 12.35 C 59.651 12.586 59.512 12.933 59.512 13.39 Z M 75.298 17.032 C 74.743 17.032 74.208 16.921 73.695 16.699 C 73.195 16.476 72.743 16.158 72.364 15.762 C 71.978 15.364 71.668 14.898 71.448 14.389 L 71.448 16.782 L 68.868 16.782 L 68.868 0.969 L 71.448 0.969 L 71.448 8.209 C 71.628 7.682 71.892 7.204 72.239 6.774 C 72.599 6.33 73.037 5.976 73.549 5.713 C 74.063 5.449 74.646 5.317 75.298 5.317 C 76.199 5.317 77.004 5.567 77.711 6.067 C 78.432 6.566 78.994 7.259 79.396 8.147 C 79.799 9.035 80 10.04 80 11.164 C 80 12.288 79.799 13.3 79.396 14.202 C 78.994 15.09 78.432 15.783 77.711 16.282 C 77.004 16.782 76.199 17.032 75.298 17.032 Z M 71.365 11.164 C 71.365 11.982 71.483 12.697 71.719 13.307 C 71.955 13.917 72.295 14.389 72.739 14.722 C 73.196 15.041 73.737 15.201 74.361 15.201 C 74.999 15.201 75.541 15.041 75.984 14.722 C 76.442 14.389 76.782 13.924 77.004 13.328 C 77.24 12.718 77.357 11.996 77.357 11.164 C 77.357 10.346 77.239 9.638 77.004 9.042 C 76.782 8.432 76.442 7.967 75.984 7.648 C 75.54 7.315 74.999 7.148 74.361 7.148 C 73.737 7.148 73.196 7.315 72.738 7.648 C 72.294 7.967 71.955 8.431 71.718 9.042 C 71.483 9.638 71.365 10.346 71.365 11.164 Z"></path></g></svg></div><div style="opacity:1;filter:blur(0px);transform:none"><svg xmlns="http://www.w3.org/2000/svg" width="83" height="28" viewBox="0 0 83 28" fill="currentColor" class="text-text-secondary" style="height:28px;width:83px"><path d="M 46 5.27 L 50.868 5.27 L 48.418 22.76 L 43.551 22.76 Z M 39.863 5.27 L 36.578 15.345 L 35.144 5.27 L 31.74 5.27 L 27.44 15.317 L 26.901 5.269 L 22.182 5.269 L 23.825 22.761 L 27.737 22.761 L 32.575 11.698 L 34.277 22.761 L 38.13 22.761 L 44.49 5.269 L 39.862 5.269 Z M 80.73 15.434 L 69.174 15.434 C 69.234 17.707 70.593 19.202 72.594 19.202 C 74.102 19.202 75.296 18.394 76.222 16.855 L 80.124 18.631 C 78.783 21.276 75.958 23 72.474 23 C 67.726 23 64.574 19.8 64.574 14.658 C 64.574 9.007 68.278 5 73.504 5 C 78.104 5 81 8.11 81 12.953 C 81 13.761 80.91 14.568 80.731 15.435 Z M 76.4 12.085 C 76.4 10.052 75.265 8.766 73.444 8.766 C 71.622 8.766 70.009 10.112 69.591 12.086 L 76.4 12.086 Z M 6.969 10.541 L 2 16.355 L 10.873 16.355 L 11.87 13.613 L 8.068 13.613 L 10.392 10.923 L 10.399 10.852 L 8.889 8.249 L 15.684 8.249 L 10.416 22.76 L 14.02 22.76 L 20.381 5.269 L 3.947 5.269 L 6.967 10.541 Z M 58.781 8.767 C 60.499 8.767 62.004 9.691 63.318 11.277 L 64.008 6.346 C 62.783 5.516 61.126 5 58.93 5 C 54.57 5 52.12 7.556 52.12 10.8 C 52.12 13.05 53.375 14.426 55.436 15.316 L 56.421 15.764 C 58.258 16.549 58.751 16.938 58.751 17.768 C 58.751 18.598 57.921 19.173 56.661 19.173 C 54.577 19.18 52.89 18.111 51.621 16.287 L 50.917 21.312 C 52.364 22.416 54.217 23 56.661 23 C 60.805 23 63.351 20.608 63.351 17.29 C 63.351 15.032 62.351 13.581 59.827 12.445 L 58.752 11.937 C 57.258 11.272 56.751 10.905 56.751 10.173 C 56.751 9.38 57.445 8.767 58.781 8.767 Z"></path></svg></div></div></div></div></section><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))]"><hr class="col-span-6 border-0 border-t border-divider min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 min-1440:col-span-12 min-1440:col-start-3"/></div><section class="flex flex-col gap-y-80 bg-background-primary py-section"><style>
        /* Spacing lives on the cards, not the flex track's own \`gap\` \u2014 see
           \`TICKER_COPY_WIDTH_PX\` for why that distinction is what keeps the loop seamless. */
        .problem-ticker-copy > * {
          margin-right: 20px;
        }
      </style><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))]"><div class="col-span-6 flex flex-col gap-y-44 text-title-2 text-text-secondary min-768:text-title-1 min-768:col-span-8 min-1200:col-span-11 min-1200:col-start-2 min-1440:col-span-10 min-1440:col-start-3 min-1728:col-span-8 min-1728:col-start-3"><p class="text-text-primary"><span>Design research took hours.</span><span> <br class="hidden min-768:block"/>Now, it&#x27;s one search.</span></p><p><span>Every designer has that folder.</span><span> <br class="hidden min-768:block"/>Hundreds of screenshots saved for later,</span><span> <br class="hidden min-768:block"/>yet somehow never the right one.</span></p></div></div><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))]" style="--grid-row-gap:64px"><div class="col-span-6 min-w-0 text-title-2 text-text-primary min-768:col-span-8 min-768:text-title-1 min-1200:col-span-12 min-1200:col-start-2 min-1440:col-start-3"><div><span aria-hidden="true"><span class="whitespace-nowrap"><span class="relative -top-4 inline-block pr-12 align-middle min-768:pr-16"><span aria-hidden="true" class="shrink-0 block size-32 min-768:size-40"></span></span>Joyful</span> onboarding<span aria-hidden="true">|</span></span><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">Joyful onboarding</span></div></div><div class="col-span-6 -mx-20 overflow-hidden min-768:col-span-8 min-1200:col-span-16 min-1200:col-start-1 min-1440:col-span-16 min-1440:col-start-1 min-1728:relative min-1728:left-1/2 min-1728:mx-0 min-1728:w-screen min-1728:-translate-x-1/2"><div class="flex w-max items-center"><div class="problem-ticker-copy flex items-center" aria-hidden="false"><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="0"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Visitors screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Visitors%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Visitors app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Visitors%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Perplexity screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Perplexity%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Perplexity app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Perplexity%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Visitors screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Visitors%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Visitors app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Visitors%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Luma screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Luma%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Luma app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Luma%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Stripe screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Stripe%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Stripe app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Stripe%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="1"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Outsiders screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Outsiders%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Outsiders app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Outsiders%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Granola screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Granola%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Granola app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Granola%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Apple Fitness screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Apple%20Fitness%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Apple Fitness app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Apple%20Fitness%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Cash App screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Cash%20App%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Cash App app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Cash%20App%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="2"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="fal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/fal%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="fal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/fal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Manus screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Manus%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Manus app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Manus%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Fey screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Fey%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Fey app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Fey%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Spotify screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Spotify%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Spotify app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Spotify%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Shopify screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Shopify%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Shopify app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Shopify%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="3"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Duolingo screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Duolingo%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Duolingo app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Duolingo%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Grok Bot screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Grok%20Bot%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Grok Bot app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Grok%20Bot%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Mozi screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Mozi%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Mozi app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Mozi%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Duolingo screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Duolingo%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Duolingo app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Duolingo%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="4"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Midday screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Midday%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Midday app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Midday%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Higgsfield screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Higgsfield%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Higgsfield app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Higgsfield%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Threads screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Threads%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Threads app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Threads%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Claude screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Claude%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Claude app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Claude%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Contra screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Contra%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Contra app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Contra%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="5"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Phantom screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Phantom%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Phantom app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Phantom%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Claude screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Claude%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Claude app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Claude%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Outsiders screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Outsiders%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Outsiders app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Outsiders%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Bump screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Bump%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Bump app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Bump%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Strava screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Strava%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Strava app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Strava%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="6"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Dropbox screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Dropbox%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Dropbox app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Dropbox%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Devin screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Devin%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Devin app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Devin%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Linear screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Linear%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Linear app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Linear%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Savee screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Savee%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Savee app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Savee%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Grok screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Grok%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Grok app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Grok%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="7"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Comet screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Comet%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Comet app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Comet%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Oura screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Oura%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Oura app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Oura%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Moonly screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Moonly%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Moonly app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Moonly%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Zing screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Zing%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Zing app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Zing%20logo.png"/></div></div></div></div><div class="problem-ticker-copy flex items-center" aria-hidden="true"><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="8"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Visitors screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Visitors%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Visitors app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Visitors%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Perplexity screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Perplexity%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Perplexity app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Perplexity%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Visitors screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Visitors%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Visitors app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Visitors%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Luma screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Luma%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Luma app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Luma%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Stripe screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Stripe%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Stripe app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Stripe%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="9"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Outsiders screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Outsiders%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Outsiders app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Outsiders%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Granola screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Granola%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Granola app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Granola%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Apple Fitness screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Apple%20Fitness%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Apple Fitness app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Apple%20Fitness%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Cash App screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Cash%20App%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Cash App app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Cash%20App%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="10"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="fal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/fal%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="fal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/fal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Manus screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Manus%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Manus app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Manus%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Fey screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Fey%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Fey app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Fey%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Spotify screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Spotify%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Spotify app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Spotify%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Shopify screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Shopify%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Shopify app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Shopify%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="11"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Duolingo screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Duolingo%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Duolingo app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Duolingo%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Grok Bot screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Grok%20Bot%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Grok Bot app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Grok%20Bot%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Mozi screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Mozi%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Mozi app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Mozi%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Duolingo screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Duolingo%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Duolingo app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Duolingo%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="12"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Midday screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Midday%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Midday app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Midday%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Higgsfield screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Higgsfield%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Higgsfield app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Higgsfield%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Threads screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Threads%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Threads app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Threads%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Claude screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Claude%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Claude app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Claude%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Contra screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Contra%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Contra app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Contra%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="13"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Phantom screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Phantom%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Phantom app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Phantom%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Claude screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Claude%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Claude app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Claude%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Outsiders screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Outsiders%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Outsiders app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Outsiders%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Bump screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Bump%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Bump app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Bump%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Strava screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Strava%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Strava app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Strava%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:464px;--problem-card-desktop-width:576px" data-problem-screen-card="14"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Dropbox screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/delightful-onboarding/Dropbox%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Dropbox app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Dropbox%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Devin screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/ai-chat-search/Devin%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Devin app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Devin%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Linear screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/clean-dashboards/Linear%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Linear app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Linear%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Savee screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/editable-profiles/Savee%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Savee app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Savee%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 h-[260px] aspect-[368/230] web-screen-border-radius min-768:h-[320px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Grok screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 512px, 416px" src="/assets/images/problem/multi-step-forms/Grok%20Web.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Grok app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Grok%20logo.png"/></div></div></div><div class="relative h-[308px] w-(--problem-card-mobile-width) shrink-0 overflow-hidden rounded-32 min-768:h-[384px] min-768:w-(--problem-card-desktop-width)" style="--problem-card-mobile-width:208px;--problem-card-desktop-width:304px" data-problem-screen-card="15"><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" style="opacity:1;transform:translateY(0px);filter:blur(0px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Opal screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/delightful-onboarding/Opal%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Opal app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/delightful-onboarding/Opal%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Comet screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/ai-chat-search/Comet%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Comet app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/ai-chat-search/Comet%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Oura screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/clean-dashboards/Oura%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Oura app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/clean-dashboards/Oura%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Moonly screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/editable-profiles/Moonly%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Moonly app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/editable-profiles/Moonly%20logo.png"/></div></div><div class="absolute inset-0 overflow-hidden rounded-[inherit] bg-background-secondary" aria-hidden="true" style="opacity:0;transform:translateY(16px);filter:blur(4px)"><div class="absolute top-24 left-24 screen-inset-border min-768:top-32 min-768:left-32 w-[160px] aspect-[207/448.7633972167969] mobile-screen-border-radius min-768:w-[240px]"><div class="absolute inset-0 overflow-hidden rounded-[inherit] drop-shadow-[0px_8.989px_13.483px_rgba(0,0,0,0.04)]"><img alt="Zing screenshot" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 240px, 160px" src="/assets/images/problem/multi-step-forms/Zing%20iOS.png"/></div></div><div class="absolute top-[18px] left-[18px] size-56 rounded-[30%] drop-shadow-[0px_12px_40px_rgba(0,0,0,0.16)] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset min-768:top-20 min-768:left-20 min-768:size-[62.921px] min-768:drop-shadow-[0px_13.483px_44.944px_rgba(0,0,0,0.16)]"><img alt="Zing app icon" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="(min-width: 768px) 63px, 56px" src="/assets/images/problem/multi-step-forms/Zing%20logo.png"/></div></div></div></div></div></div></div></section><section class="jsx-36e81f44ddff37dc flex flex-col items-center bg-background-primary py-section"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))]" style="--grid-row-gap:80px"><div class="jsx-36e81f44ddff37dc col-span-6 col-start-1 flex w-full flex-col items-center gap-y-section-content min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 min-1440:col-span-12 min-1440:col-start-3"><h2 class="jsx-36e81f44ddff37dc text-center type-section-title text-text-primary"><span class="jsx-36e81f44ddff37dc block whitespace-nowrap">One library</span><span class="jsx-36e81f44ddff37dc block whitespace-nowrap">for all your needs.</span></h2><div class="jsx-36e81f44ddff37dc one-library-grid grid h-[2084px] w-full grid-cols-1 grid-rows-6 gap-20 min-768:h-[1034px] min-768:grid-cols-2 min-768:grid-rows-3 min-1200:h-[680px] min-1200:grid-cols-3 min-1200:grid-rows-2"><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">Apps</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="jsx-36e81f44ddff37dc flex size-full items-center justify-center pt-0 pb-24"><div style="opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:0ms"><div class="relative" style="width:235px;height:100px"><div class="absolute flex items-center justify-center" style="left:1px;top:5px;width:95px;height:95px;z-index:0"><div style="transform:rotate(-12deg)"><div class="relative rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:80px;height:80px;filter:drop-shadow(0 8px 24px rgba(0, 0, 0, 0.04))"><div class="absolute inset-0 rounded-[30%]" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/chatgpt.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/luma.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/okx.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/paypal.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/apple-health.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/tinder.png"/></div></div></div></div><div class="absolute flex items-center justify-center" style="left:69px;top:0;width:98px;height:98px;z-index:10"><div><div class="relative rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:98px;height:98px;filter:drop-shadow(0 8px 24px rgba(0, 0, 0, 0.04))"><div class="absolute inset-0 rounded-[30%]" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/claude.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/airbnb.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/coinbase.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/wise.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/strava.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="98" height="98" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/tiktok.png"/></div></div></div></div><div class="absolute flex items-center justify-center" style="left:140px;top:5px;width:95px;height:95px;z-index:0"><div style="transform:rotate(12deg)"><div class="relative rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:80px;height:80px;filter:drop-shadow(0 8px 24px rgba(0, 0, 0, 0.04))"><div class="absolute inset-0 rounded-[30%]" style="opacity:1;filter:blur(0px);transform:none"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/grok.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/uber.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/phantom.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/apple-wallet.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/the-outsiders.png"/></div><div class="absolute inset-0 rounded-[30%] pointer-events-none" style="opacity:0;filter:blur(7px);transform:scale(0.78)"><img alt="" draggable="false" loading="lazy" width="80" height="80" decoding="async" data-nimg="1" class="pointer-events-none size-full rounded-[30%] object-cover select-none" style="color:transparent" src="/assets/images/hero-app-icons/retro.png"/></div></div></div></div></div></div></div></div></div></div><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">Sites</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="jsx-36e81f44ddff37dc one-library-sites-layout relative size-full min-h-0 min-768:flex min-768:flex-col min-768:items-start min-768:justify-center min-768:pt-32 min-768:pr-40 min-768:pb-40 min-768:pl-40"><div class="jsx-36e81f44ddff37dc one-library-sites-frame absolute top-32 right-40 left-40 aspect-[600/375] min-768:static min-768:min-h-0 min-768:flex-1"><div class="relative size-full" style="opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:100ms"><div class="absolute inset-0"><div class="absolute inset-0 web-screen-border-radius screen-inset-border" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:right center;will-change:transform, opacity;opacity:1;transform:none"></div><div class="absolute inset-0 web-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:right center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"></div><div class="absolute inset-0 web-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:right center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"></div></div></div></div></div></div></div></div><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">Screens</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="jsx-36e81f44ddff37dc relative size-full"><div class="absolute top-32 left-[calc(50%-80px)] h-[347px] w-[160px]" style="opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:200ms"><div class="absolute inset-0"><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:1;transform:none"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/chatgpt.png"/></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/opal.png"/></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/grok-bot.png"/></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/headspace.png"/></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/ordinary.png"/></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.97)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-cover select-none" style="color:transparent" src="/assets/images/one-library/wallet.png"/></div></div></div></div></div></div></div><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">Flows</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="relative size-full overflow-hidden"><div class="absolute" style="top:16px;left:16px;width:2408px;height:394.87px"><div class="absolute top-0" style="left:0;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:300ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/01.png"/></div></div><div class="absolute top-0" style="left:172px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:400ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/02.png"/></div></div><div class="absolute top-0" style="left:344px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:500ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/03.png"/></div></div><div class="absolute top-0" style="left:516px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:600ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/04.png"/></div></div><div class="absolute top-0" style="left:688px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:700ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/05.png"/></div></div><div class="absolute top-0" style="left:860px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:800ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/06.png"/></div></div><div class="absolute top-0" style="left:1032px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:900ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/07.png"/></div></div><div class="absolute top-0" style="left:1204px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:300ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/01.png"/></div></div><div class="absolute top-0" style="left:1376px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:400ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/02.png"/></div></div><div class="absolute top-0" style="left:1548px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:500ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/03.png"/></div></div><div class="absolute top-0" style="left:1720px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:600ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/04.png"/></div></div><div class="absolute top-0" style="left:1892px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:700ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/05.png"/></div></div><div class="absolute top-0" style="left:2064px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:800ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/06.png"/></div></div><div class="absolute top-0" style="left:2236px;width:208px;height:394.87px;opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:900ms"><div class="absolute mobile-screen-border-radius screen-inset-border" style="top:16px;left:24px;width:160px;height:347px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="160" height="347" decoding="async" data-nimg="1" class="size-full rounded-[inherit] object-fill select-none" style="color:transparent" src="/assets/images/one-library/07.png"/></div></div></div></div></div></div></div><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">Animations</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="jsx-36e81f44ddff37dc relative size-full"><div class="absolute top-32 left-[calc(50%-80px)] h-[347px] w-[160px]" style="opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:400ms"><div class="absolute inset-0"><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:1;transform:none"></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.98)"></div><div class="absolute inset-0 mobile-screen-border-radius screen-inset-border pointer-events-none" style="box-shadow:0 8px 24px rgba(0, 0, 0, 0.04);transform-origin:center;will-change:transform, opacity;opacity:0;transform:translateY(8px) scale(0.98)"></div></div></div></div></div></div></div><div class="one-library-item relative min-w-0"><div class="relative flex size-full min-h-0 flex-col overflow-hidden rounded-card bg-background-secondary"><p class="flex basis-[50px] shrink-0 items-start justify-center pt-24 text-feature-bold text-text-primary">UI Elements</p><div class="relative min-h-0 w-full flex-1 overflow-hidden"><div class="absolute inset-0" style="opacity:0;transform:translateY(24px);transition:opacity 1000ms cubic-bezier(0.19,1,0.22,1), transform 1000ms cubic-bezier(0.19,1,0.22,1);transition-delay:500ms"><div class="absolute inset-0"><div class="absolute inset-0" style="will-change:transform, opacity;opacity:1;transform:none"><div class="flex size-full items-center justify-center pt-32 pr-40 pb-40 pl-40"><div class="flex items-center gap-8" role="img" aria-label="Animated example of a tab bar UI element: Tray, Scan, Star, Chevrons tabs and a Search button"><div class="relative flex rounded-full bg-background-primary" style="padding:4px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><div class="absolute" style="inset:4px;background-color:rgb(247,247,247);clip-path:inset(0 75% 0 0 round 999px)"></div><div class="relative flex items-center justify-center" style="height:40px;width:54px"><img alt="" draggable="false" loading="lazy" width="20" height="20" decoding="async" data-nimg="1" class="select-none" style="color:transparent;width:20px;height:20px" src="/assets/images/one-library/tray.png"/></div><div class="relative flex items-center justify-center" style="height:40px;width:54px"><img alt="" draggable="false" loading="lazy" width="20" height="20" decoding="async" data-nimg="1" class="select-none" style="color:transparent;width:20px;height:20px" src="/assets/images/one-library/scan.png"/></div><div class="relative flex items-center justify-center" style="height:40px;width:54px"><img alt="" draggable="false" loading="lazy" width="20" height="20" decoding="async" data-nimg="1" class="select-none" style="color:transparent;width:20px;height:20px" src="/assets/images/one-library/star.png"/></div><div class="relative flex items-center justify-center" style="height:40px;width:54px"><img alt="" draggable="false" loading="lazy" width="20" height="20" decoding="async" data-nimg="1" class="select-none" style="color:transparent;width:20px;height:20px" src="/assets/images/one-library/chevrons.png"/></div></div><div class="flex items-center justify-center rounded-full bg-background-primary" style="height:48px;width:48px;box-shadow:0 8px 24px rgba(0, 0, 0, 0.04)"><img alt="" draggable="false" loading="lazy" width="20" height="20" decoding="async" data-nimg="1" class="select-none" style="color:transparent;width:20px;height:20px" src="/assets/images/one-library/search.png"/></div></div></div></div></div></div></div></div></div></div></div></div></section><section aria-labelledby="mcp-heading" class="bg-background-primary py-section"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] section-content-gap"><div class="col-span-6 flex min-w-0 flex-col items-center justify-center gap-y-40 min-768:col-span-8 min-1200:gap-y-80 min-1200:col-span-6 min-1200:col-start-2 min-1200:row-start-1 min-1200:items-start min-1440:col-span-5 min-1440:col-start-3"><div class="contents min-1200:flex min-1200:flex-col min-1200:items-start min-1200:gap-y-40"><h2 id="mcp-heading" class="text-center type-section-title text-text-primary min-1200:text-left"><span class="block text-wrap">Give your AI agents</span><span class="block text-wrap">access to Kern.</span></h2><div class="order-2 flex flex-col items-center gap-16 min-1200:order-none min-1200:flex-row min-1200:flex-wrap"><a href="/docs" class="shrink-0 rounded-full bg-background-tertiary px-20 py-[11px] text-body-bold text-text-primary hover:bg-background-tertiary-hover focus-visible:outline-2 focus-visible:outline-offset-4">Connect MCP</a><p class="text-caption text-text-secondary">Available on Pro &amp; Team plans</p></div></div><div class="YCexTG_logos flex items-center text-text-primary" role="group" aria-label="Compatible AI tools"><span class="YCexTG_logoSlot" data-logo-slot="true" tabindex="0" role="img" aria-label="Cursor"><span class="YCexTG_logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="466.73" height="532.09" viewBox="0 0 466.73 532.09" fill="currentColor" class="h-32 w-28 shrink-0 min-768:h-40 min-768:w-[35px]"><path d="M457.43,125.94L244.42,2.96c-6.84-3.95-15.28-3.95-22.12,0L9.3,125.94c-5.75,3.32-9.3,9.46-9.3,16.11v247.99c0,6.65,3.55,12.79,9.3,16.11l213.01,122.98c6.84,3.95,15.28,3.95,22.12,0l213.01-122.98c5.75-3.32,9.3-9.46,9.3-16.11v-247.99c0-6.65-3.55-12.79-9.3-16.11h-.01ZM444.05,151.99l-205.63,356.16c-1.39,2.4-5.06,1.42-5.06-1.36v-233.21c0-4.66-2.49-8.97-6.53-11.31L24.87,145.67c-2.4-1.39-1.42-5.06,1.36-5.06h411.26c5.84,0,9.49,6.33,6.57,11.39h-.01Z"></path></svg></span><span data-app-name="true" class="YCexTG_appName text-caption-bold text-text-primary" aria-hidden="true">Cursor</span></span><span class="YCexTG_logoSlot" data-logo-slot="true" tabindex="0" role="img" aria-label="ChatGPT"><span class="YCexTG_logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="currentColor" class="size-32 shrink-0 min-768:size-40"><path d="M44.5592 19.6457C45.6482 16.3772 45.2732 12.7967 43.5317 9.82372C40.9127 5.26372 35.6477 2.91772 30.5057 4.02172C28.2182 1.44472 24.9317 -0.0207774 21.4862 0.000222635C16.2302 -0.0117774 11.5667 3.37222 9.94969 8.37322C6.57319 9.06472 3.65869 11.1782 1.95319 14.1737C-0.685307 18.7217 -0.0838072 24.4547 3.44119 28.3547C2.35219 31.6232 2.72719 35.2037 4.46869 38.1767C7.08769 42.7367 12.3527 45.0827 17.4947 43.9787C19.7807 46.5557 23.0687 48.0212 26.5142 47.9987C31.7732 48.0122 36.4382 44.6252 38.0552 39.6197C41.4317 38.9282 44.3462 36.8147 46.0517 33.8192C48.6872 29.2712 48.0842 23.5427 44.5607 19.6427L44.5592 19.6457ZM26.5172 44.8622C24.4127 44.8652 22.3742 44.1287 20.7587 42.7802C20.8322 42.7412 20.9597 42.6707 21.0422 42.6197L30.6002 37.0997C31.0892 36.8222 31.3892 36.3017 31.3862 35.7392V22.2647L35.4257 24.5972C35.4692 24.6182 35.4977 24.6602 35.5037 24.7082V35.8667C35.4977 40.8287 31.4792 44.8517 26.5172 44.8622ZM7.19119 36.6077C6.13669 34.7867 5.75719 32.6522 6.11869 30.5807C6.18919 30.6227 6.31369 30.6992 6.40219 30.7502L15.9602 36.2702C16.4447 36.5537 17.0447 36.5537 17.5307 36.2702L29.1992 29.5322V34.1972C29.2022 34.2452 29.1797 34.2917 29.1422 34.3217L19.4807 39.9002C15.1772 42.3782 9.68119 40.9052 7.19269 36.6077H7.19119ZM4.67569 15.7442C5.72569 13.9202 7.38319 12.5252 9.35719 11.8007C9.35719 11.8832 9.35269 12.0287 9.35269 12.1307V23.1722C9.34969 23.7332 9.64969 24.2537 10.1372 24.5312L21.8057 31.2677L17.7662 33.6002C17.7257 33.6272 17.6747 33.6317 17.6297 33.6122L7.96669 28.0292C3.67219 25.5422 2.19919 20.0477 4.67419 15.7457L4.67569 15.7442ZM37.8647 23.4677L26.1962 16.7297L30.2357 14.3987C30.2762 14.3717 30.3272 14.3672 30.3722 14.3867L40.0352 19.9652C44.3372 22.4507 45.8117 27.9542 43.3262 32.2562C42.2747 34.0772 40.6187 35.4722 38.6462 36.1982V24.8267C38.6507 24.2657 38.3522 23.7467 37.8662 23.4677H37.8647ZM41.8847 17.4167C41.8142 17.3732 41.6897 17.2982 41.6012 17.2472L32.0432 11.7272C31.5587 11.4437 30.9587 11.4437 30.4727 11.7272L18.8042 18.4652V13.8002C18.8012 13.7522 18.8237 13.7057 18.8612 13.6757L28.5227 8.10172C32.8262 5.61922 38.3282 7.09672 40.8092 11.4017C41.8577 13.2197 42.2372 15.3482 41.8817 17.4167H41.8847ZM16.6082 25.7312L12.5672 23.3987C12.5237 23.3777 12.4952 23.3357 12.4892 23.2877V12.1292C12.4922 7.16122 16.5227 3.13522 21.4907 3.13822C23.5922 3.13822 25.6262 3.87622 27.2417 5.22022C27.1682 5.25922 27.0422 5.32972 26.9582 5.38072L17.4002 10.9007C16.9112 11.1782 16.6112 11.6972 16.6142 12.2597L16.6082 25.7282V25.7312ZM18.8027 21.0002L24.0002 17.9987L29.1977 20.9987V27.0002L24.0002 30.0002L18.8027 27.0002V21.0002Z"></path></svg></span><span data-app-name="true" class="YCexTG_appName text-caption-bold text-text-primary" aria-hidden="true">ChatGPT</span></span><span class="YCexTG_logoSlot" data-logo-slot="true" tabindex="0" role="img" aria-label="Claude"><span class="YCexTG_logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="currentColor" class="size-32 shrink-0 min-768:size-40"><path d="M9.4159 31.9201L18.861 26.6238L19.0198 26.1639L18.861 25.908H18.4007L16.8222 25.8108L11.4255 25.665L6.74509 25.4706L2.21055 25.2277L1.06962 24.9848L0 23.5757L0.110205 22.8727L1.06962 22.2281L2.44392 22.348L5.48099 22.5553L10.0382 22.8695L13.3443 23.0638L18.2419 23.5724H19.0198L19.13 23.2582L18.8642 23.0638L18.6568 22.8695L13.9407 19.6755L8.83571 16.3002L6.16166 14.3566L4.71605 13.3718L3.98677 12.4486L3.67236 10.4338L4.98508 8.98907L6.74833 9.10892L7.19887 9.22878L8.98481 10.6022L12.7998 13.5532L17.7816 17.2201L18.5109 17.8259L18.8026 17.6186L18.8383 17.4728L18.5109 16.9254L15.8012 12.0308L12.91 7.05196L11.6232 4.98852L11.2829 3.75111C11.1629 3.24254 11.0754 2.81495 11.0754 2.29343L12.5697 0.265622L13.3962 0L15.3896 0.265622L16.229 0.994467L17.4672 3.82561L19.4736 8.2829L22.5852 14.3436L23.496 16.1414L23.9822 17.8065L24.1637 18.315H24.4781V18.0235L24.7341 14.6093L25.2074 10.4176L25.6676 5.02416L25.8265 3.50493L26.5784 1.68444L28.0727 0.699691L29.2395 1.25685L30.1989 2.63031L30.066 3.51788L29.4956 7.22365L28.3773 13.0285L27.648 16.9156H28.0727L28.5588 16.4297L30.5263 13.8189L33.8324 9.68876L35.291 8.04967L36.9926 6.2389L38.0849 5.37724H40.1496L41.6698 7.63504L40.9891 9.96734L38.8629 12.6624L37.0996 14.9462L34.5714 18.3474L32.9929 21.0684L33.1388 21.2855L33.5148 21.2498L39.2259 20.0351L42.3116 19.4779L45.9937 18.8463L47.6597 19.6237L47.8412 20.4141L47.1864 22.0305L43.2483 23.0023L38.6295 23.9255L31.7515 25.5516L31.6672 25.6132L31.7645 25.733L34.8631 26.0246L36.1888 26.0958H39.4333L45.475 26.5461L47.0535 27.5892L48 28.8654L47.8412 29.8372L45.4102 31.0746L42.1301 30.2972L34.4742 28.4767L31.8487 27.8224H31.4857V28.0394L33.6736 30.1774L37.683 33.7957L42.7038 38.4603L42.9598 39.6134L42.3148 40.5237L41.6341 40.4265L37.2228 37.1095L35.5211 35.6161L31.6672 32.3736H31.4112V32.7137L32.2993 34.0127L36.9894 41.0582L37.2325 43.2188L36.8922 43.9217L35.6767 44.3461L34.3413 44.1031L31.5959 40.2516L28.763 35.9142L26.4779 32.027L26.1992 32.1857L24.8508 46.701L24.2188 47.4428L22.7602 48L21.5447 47.0768L20.8997 45.5835L21.5447 42.6325L22.3226 38.7809L22.9547 35.7198L23.5252 31.9169L23.8655 30.6535L23.8428 30.5693L23.564 30.6049L20.6955 34.5407L16.3328 40.433L12.8808 44.1258L12.0543 44.453L10.6216 43.7112L10.7545 42.3863L11.5551 41.2072L16.3328 35.1335L19.2143 31.3694L21.0748 29.1958L21.0618 28.8816H20.9516L8.262 37.1159L6.00284 37.4075L5.03046 36.4972L5.15038 35.0039L5.61064 34.518L9.42562 31.8942L9.41265 31.9071L9.4159 31.9201Z"></path></svg></span><span data-app-name="true" class="YCexTG_appName text-caption-bold text-text-primary" aria-hidden="true">Claude</span></span><span class="YCexTG_logoSlot" data-logo-slot="true" tabindex="0" role="img" aria-label="Figma"><span class="YCexTG_logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="currentColor" class="size-32 shrink-0 min-768:size-40"><path d="M31.201 0C36.5028 0.000105917 40.8006 4.29872 40.8006 9.60059C40.8004 12.4684 39.5405 15.0399 37.5467 16.7988C39.5412 18.5581 40.8005 21.1315 40.8006 24C40.8005 29.3018 36.5028 33.5995 31.201 33.5996C29.4515 33.5996 27.8128 33.1291 26.4002 32.3115V38.4004C26.4 43.7021 22.1023 47.9999 16.8006 48C11.499 47.9998 7.20021 43.702 7.2 38.4004C7.2 35.5326 8.45914 32.9594 10.4529 31.2002C8.45901 29.4412 7.20006 26.8678 7.2 24C7.20006 21.1322 8.45908 18.559 10.4529 16.7998C8.45921 15.0409 7.20017 12.4682 7.2 9.60059C7.20017 4.29878 11.4988 0.000211093 16.8006 0H31.201ZM16.8006 33.6006C14.1498 33.6008 12.0008 35.7496 12.0008 38.4004C12.001 41.051 14.1499 43.2 16.8006 43.2002C19.4513 43.2001 21.6002 41.0511 21.6004 38.4004V33.6006H16.8006ZM16.8006 19.2002C14.1499 19.2004 12.0009 21.3493 12.0008 24C12.0009 26.6507 14.1499 28.7996 16.8006 28.7998H21.6004V19.2002H16.8006ZM31.201 19.2002C28.5501 19.2002 26.4013 21.3491 26.4012 24C26.4013 26.6509 28.5501 28.7998 31.201 28.7998C33.8518 28.7997 36.0007 26.6508 36.0008 24C36.0007 21.3492 33.8518 19.2003 31.201 19.2002ZM26.4012 14.4004L31.201 14.3994C33.8517 14.3993 36.0005 12.2512 36.0008 9.60059C36.0008 6.94969 33.8519 4.80089 31.201 4.80078H26.4012V14.4004ZM16.8006 4.80078C14.1498 4.80099 12.0008 6.94975 12.0008 9.60059C12.0011 12.245 14.14 14.3892 16.782 14.3994H21.6004V4.80078H16.8006Z"></path></svg></span><span data-app-name="true" class="YCexTG_appName text-caption-bold text-text-primary" aria-hidden="true">Figma</span></span><span class="YCexTG_logoSlot" data-logo-slot="true" tabindex="0" role="img" aria-label="Grok"><span class="YCexTG_logo" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="50.0007" height="48" viewBox="0 0 50.0007 48" fill="currentColor" class="h-32 w-[33.333px] shrink-0 min-768:h-40 min-768:w-[41.667px]"><path d="M19.3079 30.8112L35.9304 18.526C36.7453 17.9237 37.9101 18.1586 38.2985 19.0942C40.3421 24.0278 39.429 29.9569 35.3629 34.0278C31.297 38.0985 25.6395 38.9913 20.4685 36.958L14.8195 39.5766C22.9217 45.1211 32.7604 43.7499 38.9085 37.5903C43.7853 32.7078 45.2956 26.0525 43.8834 20.051L43.8961 20.0638C41.8481 11.2472 44.3997 7.72309 49.6262 0.516866C49.7498 0.346002 49.8735 0.175136 49.9973 0L43.1195 6.88585V6.86449L19.3037 30.8155"></path><path d="M15.8802 33.7969C10.0648 28.2352 11.0675 19.6278 16.0295 14.6643C19.6987 10.9907 25.7103 9.49135 30.9581 11.6955L36.5943 9.08981C35.579 8.35509 34.2775 7.56484 32.7843 7.00953C26.0346 4.22871 17.9537 5.61271 12.4669 11.1017C7.18917 16.3857 5.52947 24.5103 8.37954 31.4432C10.5086 36.6247 7.0185 40.2897 3.50285 43.989C2.25701 45.3003 1.0069 46.6117 0 48L15.8759 33.8011"></path></svg></span><span data-app-name="true" class="YCexTG_appName text-caption-bold text-text-primary" aria-hidden="true">Grok</span></span></div></div><div class="col-span-6 flex h-[400px] min-w-0 flex-col justify-center gap-y-24 overflow-hidden rounded-card bg-background-secondary px-20 py-40 min-[560px]:px-64 min-768:col-span-6 min-768:col-start-2 min-768:h-[480px] min-1200:col-span-7 min-1200:col-start-9 min-1200:row-start-1 min-1200:aspect-square min-1200:h-auto min-1440:col-span-6 min-1440:col-start-9"><div class="y3oprG_conversation flex w-full flex-col gap-y-32" role="img" aria-label="An AI agent curates apps and gathers Kern insights for a fitness app paywall request, then responds that it found five apps and shows their paywall screens." style="opacity:1;filter:blur(0px);transform:none"><div aria-hidden="true" style="transform:translateY(28px)"><div style="opacity:0;filter:blur(4px);transform:translateY(8px)"><div class="flex justify-end" style="opacity:0;filter:blur(4px);transform:translateY(12px)"><p class="w-[319px] max-w-full rounded-20 rounded-br-8 bg-background-secondary p-20 text-compact text-text-primary">Show me how top apps design <strong class="font-semibold">paywalls</strong> that make upgrading feel worth it</p></div></div></div><div class="y3oprG_response text-compact" aria-hidden="true" style="opacity:0;filter:blur(4px);transform:translateY(8px)"><div class="y3oprG_message flex items-center gap-x-8 text-text-secondary" style="opacity:1;filter:blur(0px);transform:none"><span class="flex size-16 shrink-0 items-center justify-center rounded-[3.2px] bg-background-inverse"><svg width="700" height="565" viewBox="258 312 700 565" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="h-8 w-auto text-text-inverse"><title>Kern</title><path d="M264,871c-.1-86.2-.2-172.4-.3-258.5c0-32.8-.1-65.5,0-98.3c0-20.5-1.5-41.8,2.3-62.1c11.9-64.7,65.8-118.7,129.9-131.9c28.1-5.8,58.6-3.4,87.1-3.2c.1,106.7,.2,213.5,.3,320.2c0,27.5,0,55,0,82.6c.1,21.4,1.7,43.8-4.2,64.7c-7,24.8-22.5,46-42.8,61.6c-33.9,26-66.2,25-106.7,25c-21.9-.1-43.7-.1-65.6-.1Z"/><path d="M952,871c-35.7,.1-71.4,.2-107.1,.3c-30.7,.1-61.2,1-91.6-3.6C659,853.4,569.1,791,520.2,709.3c-12.8-21.5-32.7-63.9-19.4-88.4c12.9-23.9,59.3-17.1,82.6-17.1c32.7-.1,65.4-.1,98.1-.1c28.6-.1,55.4-1,83.5,4.8c125.4,26,187.3,141.8,187,262.5Z"/><path d="M951,317C910.4,433.3,819.9,538.6,694.7,562.6c-33.3,6.3-66.3,5.7-100,5.6c-32.9-.1-65.8-.1-98.7-.2c-.2-27,.8-52.4,8.1-78.6c24.1-87.2,102.5-153,190.4-169c31.8-5.9,65.6-3.5,97.8-3.5c52.9,0,105.8,.1,158.7,.1Z"/></svg></span><span class="grid min-w-0"><span class="y3oprG_label whitespace-nowrap" style="opacity:1;filter:blur(0px);transform:none"><span class="y3oprG_shimmer">Curating apps</span><span class="y3oprG_dots"><span>.</span><span>.</span><span>.</span></span></span><span class="y3oprG_label whitespace-nowrap" style="opacity:0;filter:blur(4px);transform:translateY(4px)"><span class="y3oprG_shimmer">Gathering insights</span><span class="y3oprG_dots"><span>.</span><span>.</span><span>.</span></span></span></span></div><p class="y3oprG_message text-text-primary" style="opacity:0;filter:blur(4px);transform:translateY(8px)">Found 5 apps</p></div><div class="y3oprG_screens" aria-hidden="true"><div class="y3oprG_screensTrack"><div class="y3oprG_screen relative mobile-screen-border-radius screen-inset-border" style="opacity:0;filter:blur(4px);transform:translateY(16px)"><img alt="" loading="eager" width="720" height="1561" decoding="async" data-nimg="1" class="block h-auto w-[160px] max-w-none rounded-[inherit] min-768:w-[190px] min-1440:w-[210px]" style="color:transparent" sizes="(min-width: 1440px) 210px, (min-width: 768px) 190px, 160px" src="/assets/images/mcp/screens/tolan.png"/></div><div class="y3oprG_screen relative mobile-screen-border-radius screen-inset-border" style="opacity:0;filter:blur(4px);transform:translateY(16px)"><img alt="" loading="eager" width="720" height="1561" decoding="async" data-nimg="1" class="block h-auto w-[160px] max-w-none rounded-[inherit] min-768:w-[190px] min-1440:w-[210px]" style="color:transparent" sizes="(min-width: 1440px) 210px, (min-width: 768px) 190px, 160px" src="/assets/images/mcp/screens/focus-flight.png"/></div><div class="y3oprG_screen relative mobile-screen-border-radius screen-inset-border" style="opacity:0;filter:blur(4px);transform:translateY(16px)"><img alt="" loading="eager" width="720" height="1561" decoding="async" data-nimg="1" class="block h-auto w-[160px] max-w-none rounded-[inherit] min-768:w-[190px] min-1440:w-[210px]" style="color:transparent" sizes="(min-width: 1440px) 210px, (min-width: 768px) 190px, 160px" src="/assets/images/mcp/screens/strava.png"/></div><div class="y3oprG_screen relative mobile-screen-border-radius screen-inset-border" style="opacity:0;filter:blur(4px);transform:translateY(16px)"><img alt="" loading="eager" width="720" height="1561" decoding="async" data-nimg="1" class="block h-auto w-[160px] max-w-none rounded-[inherit] min-768:w-[190px] min-1440:w-[210px]" style="color:transparent" sizes="(min-width: 1440px) 210px, (min-width: 768px) 190px, 160px" src="/assets/images/mcp/screens/any-distance.png"/></div><div class="y3oprG_screen relative mobile-screen-border-radius screen-inset-border" style="opacity:0;filter:blur(4px);transform:translateY(16px)"><img alt="" loading="eager" width="720" height="1561" decoding="async" data-nimg="1" class="block h-auto w-[160px] max-w-none rounded-[inherit] min-768:w-[190px] min-1440:w-[210px]" style="color:transparent" sizes="(min-width: 1440px) 210px, (min-width: 768px) 190px, 160px" src="/assets/images/mcp/screens/duolingo.png"/></div></div></div></div></div></div></section><section class="flex flex-col items-center gap-y-section bg-background-secondary py-section text-text-primary"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] section-content-gap"><div class="col-span-6 flex flex-col items-center gap-y-40 text-center min-768:col-span-6 min-768:col-start-2 min-1200:col-span-8 min-1200:col-start-5"><h2 class="max-w-[565px] type-section-title">Trusted by teams that build world-class apps.</h2><a class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-tertiary text-text-primary hover:bg-background-tertiary-hover active:bg-background-tertiary-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out" href="/"><span class="flex items-center justify-center gap-x-8"><span class="truncate">Read stories</span></span></a></div><div class="col-span-6 -mx-20 min-[980px]:mx-0 min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 min-1440:col-span-12 min-1440:col-start-3"><div class="flex flex-col gap-y-24 min-[980px]:gap-y-0"><style>
        /* No Tailwind utility covers this, and \`::-webkit-scrollbar\` can't be an inline style.
           The dots are the affordance here, so the bar itself is noise. */
        .customer-story-scroller {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .customer-story-scroller::-webkit-scrollbar {
          display: none;
        }
      </style><div class="customer-story-scroller flex snap-x snap-mandatory scroll-px-20 gap-12 overflow-x-auto px-20 min-768:gap-20 min-[980px]:snap-none min-[980px]:scroll-px-0 min-[980px]:overflow-x-visible min-[980px]:px-0"><a aria-label="Read the Cursor customer story" class="relative isolate flex aspect-[407/504] flex-col items-start justify-between overflow-hidden rounded-card bg-background-primary p-24 min-768:p-40 w-full max-w-[360px] shrink-0 snap-start min-[980px]:w-auto min-[980px]:shrink min-[980px]:grow min-[980px]:basis-0 min-1200:max-w-none [overflow-anchor:none] group transition-colors duration-300 ease-out hover:bg-background-secondary focus-visible:bg-background-secondary focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] motion-reduce:transition-none" href="/"><span aria-hidden="true" class="h-28 shrink-0 text-text-primary [&amp;&gt;svg]:h-full [&amp;&gt;svg]:w-auto [&amp;&gt;svg]:max-w-[164px]"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 151.465 36" fill="none"><path d="M30.9488 8.52088L16.537 0.200329C16.0742 -0.0669187 15.5032 -0.0669187 15.0404 0.200329L0.629334 8.52088C0.240302 8.7455 0.000116757 9.16092 0.000116757 9.61084V26.3893C0.000116757 26.8385 0.240302 27.2546 0.629334 27.4792L15.0411 35.7998C15.5039 36.067 16.0749 36.067 16.5377 35.7998L30.9495 27.4792C31.3385 27.2546 31.5787 26.8392 31.5787 26.3893V9.61084C31.5787 9.1616 31.3385 8.7455 30.9495 8.52088H30.9488ZM30.0435 10.2834L16.1311 34.3803C16.037 34.5427 15.7887 34.4764 15.7887 34.2883V18.5099C15.7887 18.1946 15.6203 17.903 15.3469 17.7447L1.68276 9.85576C1.52039 9.76172 1.58669 9.51342 1.77478 9.51342H29.5997C29.9948 9.51342 30.2418 9.94169 30.0442 10.284H30.0435V10.2834Z" fill="currentColor"/>
<g><path d="M48.8818 9.34235H55.0143V12.7205H49.0895C45.8934 12.7205 43.3988 14.5655 43.3988 18.4633C43.3988 22.3611 45.8934 24.2061 49.0895 24.2061H55.0143V27.5842H48.622C43.2689 27.5842 39.4754 24.4402 39.4754 18.464C39.4754 12.4878 43.5287 9.34371 48.8818 9.34371V9.34235Z" fill="currentColor"/>
<path d="M58.1325 9.34235H61.9261V20.4896C61.9261 23.2697 63.1994 24.5694 66.1878 24.5694C69.1763 24.5694 70.4496 23.2704 70.4496 20.4896V9.34235H74.2432V21.2691C74.2432 25.3224 71.6708 27.8955 66.1878 27.8955C60.7049 27.8955 58.1325 25.2967 58.1325 21.2433V9.34235Z" fill="currentColor"/>
<path d="M94.0691 14.5128C94.0691 16.5398 92.9 18.0986 91.3405 18.7745V18.8266C92.9778 19.0607 93.8093 20.2298 93.835 21.8151L93.9128 27.5835H90.1192L90.0414 22.4389C90.0157 21.2954 89.3398 20.5938 87.9887 20.5938H81.6742V27.5835H77.8806V9.34235H88.3527C91.7829 9.34235 94.0691 11.0832 94.0691 14.5134V14.5128ZM90.2491 15.033C90.2491 13.4742 89.4176 12.6163 87.8588 12.6163H81.6742V17.4491H87.9102C89.3391 17.4491 90.2491 16.5919 90.2491 15.0324V15.033Z" fill="currentColor"/>
<path d="M108.412 22.2561C108.412 20.9571 107.58 20.4111 106.333 20.3076L102.124 19.9179C98.4856 19.5803 96.5885 18.1507 96.5885 14.6947C96.5885 11.2387 98.9275 9.34163 102.279 9.34163H111.581V12.6156H102.539C101.24 12.6156 100.408 13.2915 100.408 14.5905C100.408 15.8895 101.266 16.5133 102.565 16.6175L106.853 16.9815C110.101 17.2671 112.232 18.7488 112.232 22.2304C112.232 25.7121 109.971 27.5835 106.775 27.5835H97.0567V24.3095H106.411C107.632 24.3095 108.412 23.478 108.412 22.2568V22.2561Z" fill="currentColor"/>
<path d="M123.328 9.03043C129.044 9.03043 132.656 12.6941 132.656 18.4369C132.656 24.1797 128.888 27.8954 123.172 27.8954C117.456 27.8954 113.843 24.1797 113.843 18.4369C113.843 12.6941 117.611 9.03043 123.328 9.03043ZM128.732 18.4626C128.732 14.6169 126.497 12.3565 123.249 12.3565C120.001 12.3565 117.766 14.6169 117.766 18.4626C117.766 22.3083 120.001 24.5687 123.249 24.5687C126.497 24.5687 128.732 22.3083 128.732 18.4626Z" fill="currentColor"/>
<path d="M151.469 14.5128C151.469 16.5398 150.3 18.0986 148.74 18.7745V18.8266C150.377 19.0607 151.209 20.2298 151.235 21.8151L151.312 27.5835H147.519L147.441 22.4389C147.415 21.2954 146.739 20.5938 145.388 20.5938H139.074V27.5835H135.28V9.34235H145.752C149.183 9.34235 151.469 11.0832 151.469 14.5134V14.5128ZM147.649 15.033C147.649 13.4742 146.817 12.6163 145.258 12.6163H139.074V17.4491H145.31C146.739 17.4491 147.649 16.5919 147.649 15.0324V15.033Z" fill="currentColor"/>
</g>
</svg></span><div class="w-full pt-40"><p class="text-title-3 text-text-primary text-pretty">How Cursor offloads the 20% to Kern, so the team can build the 80%</p><div class="max-h-0 transition-[max-height] duration-300 ease-out group-hover:max-h-[48px] motion-reduce:transition-none"><span aria-hidden="true" class="inline-flex items-center gap-x-8 pt-16 text-body text-text-secondary opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 motion-reduce:transition-none">SaaS/Devtools<span aria-hidden="true">\xB7</span>Read story<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" class="size-20"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path></svg></span></div></div></a><a aria-label="Read the Sanctum customer story" class="relative isolate flex aspect-[407/504] flex-col items-start justify-between overflow-hidden rounded-card bg-background-primary p-24 min-768:p-40 w-full max-w-[360px] shrink-0 snap-start min-[980px]:w-auto min-[980px]:shrink min-[980px]:grow min-[980px]:basis-0 min-1200:max-w-none [overflow-anchor:none] group transition-colors duration-300 ease-out hover:bg-background-secondary focus-visible:bg-background-secondary focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] motion-reduce:transition-none" href="/"><span aria-hidden="true" class="h-28 shrink-0 text-text-primary [&amp;&gt;svg]:h-full [&amp;&gt;svg]:w-auto [&amp;&gt;svg]:max-w-[164px]"><svg viewBox="0 0 133 26" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_8189_20134)">
<path d="M15.7638 25.4893C1.36331 25.1927 -6.13368e-05 19.8959 -6.10352e-05 12.996C-6.07336e-05 6.09622 1.57632 0.651081 15.7638 0.502809C29.9513 0.354536 31.5277 6.09622 31.5277 12.996C31.5277 19.8959 30.1643 25.7858 15.7638 25.4893Z" fill="#141414"/>
<path fill-rule="evenodd" clip-rule="evenodd" d="M11.3667 21.1513C11.3637 21.1513 11.3607 21.1513 11.3577 21.1513C7.578 21.1513 4.51392 18.0872 4.51392 14.3074C4.51392 11.0308 6.81662 8.29193 9.89206 7.6209C11.4441 5.45385 13.9831 4.04175 16.8519 4.04175C21.2738 4.04175 24.9121 7.39672 25.3602 11.7001C26.5386 12.6799 27.2887 14.157 27.2887 15.8093C27.2887 18.7596 24.897 21.1513 21.9467 21.1513C21.937 21.1513 21.9272 21.1513 21.9175 21.1513H16.8884C16.8762 21.1513 16.864 21.1513 16.8519 21.1513C16.8397 21.1513 16.8275 21.1513 16.8153 21.1513H11.3667ZM15.0552 10.9715C15.8664 10.9715 16.524 10.3139 16.524 9.5027C16.524 8.69152 15.8664 8.03394 15.0552 8.03394C14.244 8.03394 13.5865 8.69152 13.5865 9.5027C13.5865 10.3139 14.244 10.9715 15.0552 10.9715ZM20.9298 10.9715C21.741 10.9715 22.3986 10.3139 22.3986 9.50271C22.3986 8.69153 21.741 8.03394 20.9298 8.03394C20.1186 8.03394 19.4611 8.69153 19.4611 9.50271C19.4611 10.3139 20.1186 10.9715 20.9298 10.9715ZM20.6672 12.3015C21.2248 12.223 21.6954 12.1568 21.9788 12.1568C22.674 12.1568 23.2377 12.7204 23.2377 13.4157C23.2377 16.3125 20.8893 18.6609 17.9925 18.6609C15.0956 18.6609 12.7472 16.3125 12.7472 13.4157C12.7472 12.7204 13.3109 12.1568 14.0061 12.1568C14.2895 12.1568 14.7602 12.223 15.3178 12.3015C16.1283 12.4155 17.1225 12.5554 17.9925 12.5554C18.8625 12.5554 19.8567 12.4155 20.6672 12.3015ZM17.9923 17.6119C19.1419 17.6119 20.1835 17.1495 20.9412 16.4007C21.2785 16.0674 21.1676 15.4975 20.7325 15.3097C19.9973 14.9924 19.0396 14.8004 17.9921 14.8004C16.9446 14.8004 15.9869 14.9924 15.2517 15.3097C14.8166 15.4975 14.7061 16.0676 15.0434 16.4007C15.8013 17.1495 16.8427 17.6119 17.9923 17.6119Z" fill="#F7F9FB"/>
<path d="M114.672 20.95V7.77495H117.472L117.672 9.27495C118.005 8.82495 118.363 8.48328 118.747 8.24995C119.147 7.99995 119.555 7.82495 119.972 7.72495C120.405 7.62495 120.813 7.57495 121.197 7.57495C122.03 7.57495 122.738 7.74162 123.322 8.07495C123.922 8.40828 124.388 8.90828 124.722 9.57495C125.055 9.10828 125.43 8.73328 125.847 8.44995C126.263 8.14995 126.705 7.93328 127.172 7.79995C127.638 7.64995 128.13 7.57495 128.647 7.57495C129.663 7.57495 130.48 7.79162 131.097 8.22495C131.713 8.64162 132.163 9.22495 132.447 9.97495C132.73 10.7083 132.872 11.55 132.872 12.5V20.95H129.822V13.475C129.822 13.1416 129.805 12.7916 129.772 12.425C129.738 12.0583 129.647 11.7166 129.497 11.4C129.363 11.0833 129.163 10.825 128.897 10.625C128.63 10.425 128.255 10.325 127.772 10.325C127.288 10.325 126.888 10.4333 126.572 10.65C126.272 10.85 126.022 11.125 125.822 11.475C125.638 11.8083 125.505 12.1833 125.422 12.6C125.355 13 125.322 13.4 125.322 13.8V20.95H122.272V13.45C122.272 13.1333 122.247 12.8 122.197 12.45C122.163 12.0833 122.08 11.7416 121.947 11.425C121.83 11.0916 121.63 10.825 121.347 10.625C121.08 10.425 120.705 10.325 120.222 10.325C119.522 10.325 118.988 10.5166 118.622 10.9C118.272 11.2833 118.03 11.75 117.897 12.3C117.78 12.85 117.722 13.375 117.722 13.875V20.95H114.672Z" fill="#141414"/>
<path d="M106.579 21.1249C104.679 21.1249 103.221 20.6332 102.204 19.6499C101.204 18.6666 100.704 17.1666 100.704 15.1499V7.7749H103.754V14.9499C103.754 15.6499 103.846 16.2582 104.029 16.7749C104.229 17.2916 104.538 17.6916 104.954 17.9749C105.388 18.2416 105.929 18.3749 106.579 18.3749C107.279 18.3749 107.829 18.2332 108.229 17.9499C108.646 17.6499 108.938 17.2416 109.104 16.7249C109.271 16.2082 109.354 15.6166 109.354 14.9499V7.7749H112.404V15.1499C112.404 17.2166 111.888 18.7332 110.854 19.6999C109.838 20.6499 108.413 21.1249 106.579 21.1249Z" fill="#141414"/>
<path d="M96.1021 21.0999C94.6521 21.0999 93.5938 20.6999 92.9271 19.8999C92.2604 19.0999 91.9271 17.9916 91.9271 16.5749V10.4749H89.9021V7.77495H91.9271V4.07495H94.9771V7.77495H98.9771V10.4749H94.9771V15.9999C94.9771 16.4333 95.0271 16.8249 95.1271 17.1749C95.2271 17.5249 95.4104 17.7999 95.6771 17.9999C95.9438 18.1999 96.3104 18.3083 96.7771 18.3249C97.1771 18.3249 97.5188 18.2583 97.8021 18.1249C98.0854 17.9916 98.3188 17.8416 98.5021 17.6749L99.5271 19.9999C99.2104 20.2666 98.8521 20.4833 98.4521 20.6499C98.0688 20.8166 97.6771 20.9333 97.2771 20.9999C96.8771 21.0666 96.4854 21.0999 96.1021 21.0999Z" fill="#141414"/>
<path d="M83.1123 21.1249C81.7456 21.1249 80.5956 20.8499 79.6623 20.2999C78.7289 19.7333 78.0206 18.9416 77.5373 17.9249C77.0539 16.9083 76.8123 15.7333 76.8123 14.3999C76.8123 13.0666 77.0623 11.8916 77.5623 10.8749C78.0623 9.84162 78.7956 9.03328 79.7623 8.44995C80.7289 7.86662 81.9039 7.57495 83.2873 7.57495C84.3039 7.57495 85.2039 7.74995 85.9873 8.09995C86.7873 8.44995 87.4289 8.96662 87.9123 9.64995C88.4123 10.3166 88.7289 11.1499 88.8623 12.1499H85.8623C85.6623 11.5166 85.3289 11.0583 84.8623 10.775C84.4123 10.475 83.8706 10.325 83.2373 10.325C82.3873 10.325 81.7123 10.5333 81.2123 10.95C80.7289 11.35 80.3789 11.8583 80.1623 12.4749C79.9456 13.0916 79.8373 13.7333 79.8373 14.3999C79.8373 15.0999 79.9539 15.7583 80.1873 16.3749C80.4206 16.9749 80.7789 17.4583 81.2623 17.8249C81.7623 18.1916 82.4039 18.3749 83.1873 18.3749C83.8206 18.3749 84.3873 18.2333 84.8873 17.9499C85.4039 17.6666 85.7373 17.2083 85.8873 16.5749H88.9873C88.8706 17.5916 88.5289 18.4416 87.9623 19.1249C87.4123 19.7916 86.7123 20.2916 85.8623 20.6249C85.0123 20.9583 84.0956 21.1249 83.1123 21.1249Z" fill="#141414"/>
<path d="M62.7471 20.95V7.77495H65.5971L65.7721 9.44995C66.1221 8.98328 66.5304 8.61662 66.9971 8.34995C67.4637 8.08328 67.9554 7.89162 68.4721 7.77495C68.9887 7.64162 69.4721 7.57495 69.9221 7.57495C71.1721 7.57495 72.1554 7.84995 72.8721 8.39995C73.6054 8.94995 74.1221 9.68328 74.4221 10.6C74.7221 11.5166 74.8721 12.5416 74.8721 13.675V20.95H71.8221V14.175C71.8221 13.6916 71.7887 13.225 71.7221 12.775C71.6554 12.3083 71.5221 11.8916 71.3221 11.525C71.1387 11.1583 70.8721 10.8666 70.5221 10.65C70.1721 10.4333 69.7054 10.325 69.1221 10.325C68.4054 10.325 67.7971 10.5166 67.2971 10.9C66.7971 11.2833 66.4221 11.8 66.1721 12.45C65.9221 13.0833 65.7971 13.8083 65.7971 14.6249V20.95H62.7471Z" fill="#141414"/>
<path d="M53.4242 21.1249C52.8075 21.1249 52.2242 21.0416 51.6742 20.8749C51.1242 20.7083 50.6325 20.4666 50.1992 20.1499C49.7658 19.8166 49.4158 19.4083 49.1492 18.9249C48.8992 18.4249 48.7742 17.8416 48.7742 17.1749C48.7742 16.3249 48.9408 15.6333 49.2742 15.1C49.6075 14.55 50.0575 14.1333 50.6242 13.8499C51.2075 13.5666 51.8658 13.3749 52.5992 13.2749C53.3325 13.1583 54.0992 13.0999 54.8992 13.0999H57.4742C57.4742 12.5166 57.3825 12.0166 57.1992 11.6C57.0158 11.1666 56.7242 10.825 56.3242 10.575C55.9408 10.325 55.4408 10.2 54.8242 10.2C54.4242 10.2 54.0492 10.25 53.6992 10.3499C53.3658 10.4333 53.0742 10.5749 52.8242 10.775C52.5908 10.9583 52.4242 11.2 52.3242 11.5H49.1992C49.3158 10.8166 49.5492 10.2333 49.8992 9.74995C50.2658 9.24995 50.7075 8.84162 51.2242 8.52495C51.7575 8.20828 52.3408 7.97495 52.9742 7.82495C53.6075 7.65828 54.2492 7.57495 54.8992 7.57495C56.8158 7.57495 58.2075 8.12495 59.0742 9.22495C59.9575 10.3249 60.3992 11.8666 60.3992 13.8499V20.9499H57.6992L57.6242 19.2499C57.2408 19.8166 56.7825 20.2333 56.2492 20.4999C55.7158 20.7666 55.1992 20.9333 54.6992 20.9999C54.1992 21.0833 53.7742 21.1249 53.4242 21.1249ZM54.0242 18.6499C54.6908 18.6499 55.2825 18.5249 55.7992 18.2749C56.3158 18.0249 56.7242 17.6749 57.0242 17.2249C57.3408 16.7749 57.4992 16.2583 57.4992 15.6749V15.2499H55.0992C54.6992 15.2499 54.2992 15.2666 53.8992 15.2999C53.5158 15.3166 53.1658 15.3833 52.8492 15.4999C52.5325 15.5999 52.2742 15.7583 52.0742 15.9749C51.8908 16.1916 51.7992 16.4999 51.7992 16.8999C51.7992 17.2999 51.8992 17.6249 52.0992 17.8749C52.3158 18.1249 52.5908 18.3166 52.9242 18.4499C53.2742 18.5833 53.6408 18.6499 54.0242 18.6499Z" fill="#141414"/>
<path d="M41.7916 21.1249C41.1583 21.1249 40.525 21.0583 39.8916 20.9249C39.275 20.7916 38.6916 20.5749 38.1416 20.2749C37.5916 19.9583 37.1333 19.5333 36.7666 18.9999C36.4 18.4666 36.1583 17.7999 36.0416 16.9999H39.1166C39.25 17.3666 39.4583 17.6666 39.7416 17.8999C40.0416 18.1166 40.3833 18.2833 40.7666 18.3999C41.1666 18.4999 41.5583 18.5499 41.9416 18.5499C42.175 18.5499 42.425 18.5333 42.6916 18.4999C42.975 18.4666 43.2333 18.3999 43.4666 18.2999C43.7166 18.1999 43.9166 18.0583 44.0666 17.8749C44.2166 17.6749 44.2916 17.4166 44.2916 17.0999C44.2916 16.7999 44.2083 16.5666 44.0416 16.4C43.875 16.2166 43.65 16.0749 43.3666 15.9749C43.0833 15.8583 42.7416 15.7666 42.3416 15.6999C41.625 15.5499 40.8583 15.3916 40.0416 15.2249C39.225 15.0416 38.5166 14.7583 37.9166 14.3749C37.6666 14.2249 37.45 14.0499 37.2666 13.8499C37.0833 13.6499 36.925 13.4333 36.7916 13.1999C36.675 12.9499 36.5833 12.6833 36.5166 12.4C36.4666 12.1166 36.4416 11.8083 36.4416 11.475C36.4416 10.775 36.5833 10.1833 36.8666 9.69995C37.1666 9.19995 37.5583 8.79995 38.0416 8.49995C38.5416 8.18328 39.1083 7.94995 39.7416 7.79995C40.375 7.64995 41.025 7.57495 41.6916 7.57495C42.5916 7.57495 43.4083 7.71662 44.1416 7.99995C44.875 8.28328 45.4833 8.71662 45.9666 9.29995C46.4666 9.88328 46.7666 10.625 46.8666 11.525H43.9666C43.8833 11.1083 43.625 10.775 43.1916 10.525C42.775 10.275 42.2416 10.15 41.5916 10.15C41.3583 10.15 41.1166 10.175 40.8666 10.225C40.6166 10.2583 40.375 10.325 40.1416 10.4249C39.925 10.5083 39.7416 10.6416 39.5916 10.8249C39.4583 11.0083 39.3916 11.2333 39.3916 11.5C39.3916 11.75 39.45 11.9666 39.5666 12.1499C39.7 12.3333 39.8916 12.4916 40.1416 12.6249C40.4083 12.7416 40.7166 12.8416 41.0666 12.925C41.6333 13.0416 42.225 13.1583 42.8416 13.2749C43.4583 13.3916 43.9916 13.5083 44.4416 13.6249C44.975 13.7749 45.4583 13.9916 45.8916 14.2749C46.325 14.5416 46.6583 14.8999 46.8916 15.3499C47.1416 15.7833 47.2666 16.3416 47.2666 17.025C47.2666 17.8249 47.1 18.4916 46.7666 19.0249C46.45 19.5583 46.025 19.9749 45.4916 20.2749C44.9583 20.5749 44.3666 20.7916 43.7166 20.9249C43.0666 21.0583 42.425 21.1249 41.7916 21.1249Z" fill="#141414"/>
</g>
<defs>
<clipPath id="clip0_8189_20134">
<rect width="133" height="26" fill="white"/>
</clipPath>
</defs>
</svg></span><div class="w-full pt-40"><p class="text-title-3 text-text-primary text-pretty">How Sanctum&#x27;s solo designer became a &quot;1.5x designer team&quot; without hiring</p><div class="max-h-0 transition-[max-height] duration-300 ease-out group-hover:max-h-[48px] motion-reduce:transition-none"><span aria-hidden="true" class="inline-flex items-center gap-x-8 pt-16 text-body text-text-secondary opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 motion-reduce:transition-none">Fintech<span aria-hidden="true">\xB7</span>Read story<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" class="size-20"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path></svg></span></div></div></a><a aria-label="Read the OKX customer story" class="relative isolate flex aspect-[407/504] flex-col items-start justify-between overflow-hidden rounded-card bg-background-primary p-24 min-768:p-40 w-full max-w-[360px] shrink-0 snap-start min-[980px]:w-auto min-[980px]:shrink min-[980px]:grow min-[980px]:basis-0 min-1200:max-w-none [overflow-anchor:none] group transition-colors duration-300 ease-out hover:bg-background-secondary focus-visible:bg-background-secondary focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] motion-reduce:transition-none" href="/"><span aria-hidden="true" class="h-28 shrink-0 text-text-primary [&amp;&gt;svg]:h-full [&amp;&gt;svg]:w-auto [&amp;&gt;svg]:max-w-[164px]"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 81 24" fill="none">
<g clip-path="url(#clip0_8251_15991)">
<path d="M23.4826 0H0.54985C0.408422 0 0.272779 0.0561437 0.172815 0.156215C0.0727436 0.256179 0.0166016 0.391821 0.0166016 0.533357V23.4661C0.0166016 23.6075 0.0727436 23.7432 0.172815 23.8431C0.272779 23.9432 0.408422 23.9994 0.54985 23.9994H23.4826C23.6241 23.9994 23.7598 23.9432 23.8597 23.8431C23.9598 23.7432 24.016 23.6075 24.016 23.4661V0.533357C24.016 0.391821 23.9598 0.256179 23.8597 0.156215C23.7598 0.0561437 23.6241 0 23.4826 0ZM16.0161 15.4663C16.0161 15.6077 15.96 15.7434 15.8599 15.8434C15.76 15.9434 15.6243 15.9996 15.4829 15.9996H8.54967C8.40824 15.9996 8.2726 15.9434 8.17253 15.8434C8.07257 15.7434 8.01642 15.6077 8.01642 15.4663V8.53307C8.01642 8.39164 8.07257 8.256 8.17253 8.15603C8.2726 8.05596 8.40824 7.99982 8.54967 7.99982H15.4829C15.6243 7.99982 15.76 8.05596 15.8599 8.15603C15.96 8.256 16.0161 8.39164 16.0161 8.53307V15.4663Z" fill="currentColor"/>
<path d="M71.4948 8.00061H64.5617C64.2671 8.00061 64.0283 8.23932 64.0283 8.53386V15.4671C64.0283 15.7616 64.2671 16.0004 64.5617 16.0004H71.4948C71.7893 16.0004 72.0281 15.7616 72.0281 15.4671V8.53386C72.0281 8.23932 71.7893 8.00061 71.4948 8.00061Z" fill="currentColor"/>
<path d="M63.4919 0.000610352H56.5588C56.2642 0.000610352 56.0254 0.239324 56.0254 0.533967V7.46707C56.0254 7.76161 56.2642 8.00043 56.5588 8.00043H63.4919C63.7865 8.00043 64.0252 7.76161 64.0252 7.46707V0.533967C64.0252 0.239324 63.7865 0.000610352 63.4919 0.000610352Z" fill="currentColor"/>
<path d="M79.4915 0.000610352H72.5583C72.2637 0.000610352 72.0249 0.239324 72.0249 0.533967V7.46707C72.0249 7.76161 72.2637 8.00043 72.5583 8.00043H79.4915C79.786 8.00043 80.0247 7.76161 80.0247 7.46707V0.533967C80.0247 0.239324 79.786 0.000610352 79.4915 0.000610352Z" fill="currentColor"/>
<path d="M63.4919 16.0001H56.5588C56.2642 16.0001 56.0254 16.2388 56.0254 16.5334V23.4666C56.0254 23.7611 56.2642 23.9999 56.5588 23.9999H63.4919C63.7865 23.9999 64.0252 23.7611 64.0252 23.4666V16.5334C64.0252 16.2388 63.7865 16.0001 63.4919 16.0001Z" fill="currentColor"/>
<path d="M79.4915 16.0001H72.5583C72.2637 16.0001 72.0249 16.2388 72.0249 16.5334V23.4666C72.0249 23.7611 72.2637 23.9999 72.5583 23.9999H79.4915C79.786 23.9999 80.0247 23.7611 80.0247 23.4666V16.5334C80.0247 16.2388 79.786 16.0001 79.4915 16.0001Z" fill="currentColor"/>
<path d="M51.4821 0.000610352H44.549C44.2544 0.000610352 44.0156 0.239324 44.0156 0.533967V7.46707C44.0156 7.76161 44.2544 8.00043 44.549 8.00043H51.4821C51.7766 8.00043 52.0154 7.76161 52.0154 7.46707V0.533967C52.0154 0.239324 51.7766 0.000610352 51.4821 0.000610352Z" fill="currentColor"/>
<path d="M51.4821 16.0001H44.549C44.2544 16.0001 44.0156 16.2388 44.0156 16.5334V23.4666C44.0156 23.7611 44.2544 23.9999 44.549 23.9999H51.4821C51.7766 23.9999 52.0154 23.7611 52.0154 23.4666V16.5334C52.0154 16.2388 51.7766 16.0001 51.4821 16.0001Z" fill="currentColor"/>
<path d="M44.0158 8.52707C44.0158 8.38564 43.9595 8.25 43.8595 8.15003C43.7595 8.04996 43.6238 7.99382 43.4824 7.99382H36.0159V0.533357C36.0159 0.391821 35.9597 0.256179 35.8597 0.156215C35.7596 0.0561437 35.624 0 35.4826 0H28.5495C28.4079 0 28.2723 0.0561437 28.1723 0.156215C28.0723 0.256179 28.0161 0.391821 28.0161 0.533357V23.4541C28.0161 23.5955 28.0723 23.7312 28.1723 23.8311C28.2723 23.9312 28.4079 23.9874 28.5495 23.9874H35.4826C35.624 23.9874 35.7596 23.9312 35.8597 23.8311C35.9597 23.7312 36.0159 23.5955 36.0159 23.4541V15.9936H43.4824C43.6238 15.9936 43.7595 15.9374 43.8595 15.8374C43.9595 15.7374 44.0158 15.6017 44.0158 15.4603V8.52707Z" fill="currentColor"/>
</g>
<defs>
<clipPath id="clip0_8251_15991">
<rect width="80.0357" height="24" fill="currentColor"/>
</clipPath>
</defs>
</svg></span><div class="w-full pt-40"><p class="text-title-3 text-text-primary text-pretty">How OKX&#x27;s designers study apps that aren&#x27;t available in their market</p><div class="max-h-0 transition-[max-height] duration-300 ease-out group-hover:max-h-[48px] motion-reduce:transition-none"><span aria-hidden="true" class="inline-flex items-center gap-x-8 pt-16 text-body text-text-secondary opacity-0 transition-opacity duration-300 ease-out group-hover:opacity-100 motion-reduce:transition-none">Fintech<span aria-hidden="true">\xB7</span>Read story<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" class="size-20"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path></svg></span></div></div></a></div></div></div></div><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] [--grid-row-gap:40px] min-768:[--grid-row-gap:40px] min-1200:[--grid-row-gap:40px]"><blockquote class="col-span-6 flex flex-col items-start pt-40 text-title-2 min-768:text-title-1 min-768:col-span-6 min-768:col-start-2 min-1200:col-span-8 min-1200:col-start-2 min-1440:col-start-3"><span aria-hidden="true" class="text-spotlight min-768:text-showcase">\u201C</span><p>We want to spend 80% of our time designing new features. For the rest, we look to Kern since it&#x27;s easier to stick with what works.</p></blockquote><div class="col-span-6 flex items-end min-768:col-span-6 min-768:col-start-2 min-1200:col-span-4 min-1200:col-start-12 min-1200:self-stretch"><div class="flex items-center gap-x-24"><div class="relative size-48 shrink-0"><div class="customer-story-avatar relative size-48 overflow-hidden rounded-full bg-background-secondary"><img alt="" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="48px" src="/assets/images/external/52992f15d9780ccec91555272d3e4d744f5b5443-400x400.png"/></div><span class="absolute -right-[5.333px] -bottom-[5.333px] size-16 overflow-hidden rounded-[3.333px] bg-background-inverse"><img alt="" loading="lazy" decoding="async" data-nimg="fill" class="object-cover" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="16px" src="/assets/images/external/dd17c7dfe8db4b687aa6597a31555ffb31cf127a-400x400.jpg"/></span></div><div class="flex min-w-0 flex-col"><span class="text-body-bold">John Bai</span><span class="text-compact text-text-secondary">Designer at SpacexAI</span></div></div></div></div></section><section class="overflow-hidden bg-background-secondary py-section text-text-primary"><style>
        /* \`isolation\` is what keeps each icon's \`z-index\` local to its own cluster. Those values
           are the icon's pixel size \u2014 72 to 99 \u2014 chosen only to reproduce the collage's
           front-to-back order, but neither the cluster's \`position: relative\` nor the section's
           \`overflow: hidden\` opens a stacking context, so without this they competed in the *root*
           one and painted over the sticky nav (z-20 at the time, now z-50). Isolating here fixes it
           at the cause rather than by out-bidding it, and means the depth numbers stay free of the
           page's own z-index scale. */
        .finance-reel {
          isolation: isolate;
        }
        /* The responsive scale sits on this wrapper rather than inside each icon's own transform.
           It used to be the outermost factor of \`scale(var(--finance-scale)) translate(...)
           scale(size)\`, but Motion writes \`translate\` before \`scale\`, so an outer factor cannot
           be expressed on the icon itself. Hoisting it also means it still inherits down to both an
           icon and its ghost, which is what the custom property bought before. */
        .finance-reel-scale {
          position: absolute;
          inset: 0;
          transform: scale(0.75);
          transform-origin: 0 0;
        }
        .finance-icon {
          /* Every station's position is measured from this corner. */
          transform-origin: 0 0;
          will-change: transform, opacity, filter;
        }
        @media (min-width: 768px) {
          .finance-reel-scale {
            transform: none;
          }
        }
        .finance-side-reel {
          width: 84.96px;
          height: 191.04px;
        }
        .finance-side-reel .finance-reel-scale {
          transform: scale(0.6);
        }
        @container (min-width: 760px) {
          .finance-side-reel { width: 113.28px; height: 254.72px; }
          .finance-side-reel .finance-reel-scale { transform: scale(0.8); }
        }
        @container (min-width: 901px) {
          .finance-side-reel { width: 141.6px; height: 318.4px; }
          .finance-side-reel .finance-reel-scale { transform: none; }
        }
      </style><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] @container" style="--grid-row-gap:80px"><div class="col-span-6 flex flex-col items-center justify-center gap-y-40 min-768:col-span-8 min-1200:col-span-14 min-1200:col-start-2 @min-[600px]:flex-row @min-[600px]:gap-x-16 @min-[760px]:gap-x-24 @min-[901px]:gap-x-64"><div class="finance-reel relative shrink-0 h-[106.2px] w-[238.8px] min-768:h-[141.6px] min-768:w-[318.4px] @min-[600px]:hidden"><div class="finance-reel-scale"><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(50.4px) translateY(31.999999999999993px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-4.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:99;transform:translateX(109.6px)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(184.8px) translateY(31.999999999999993px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-1.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-4.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(246.39999999999998px) translateY(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-1.png"/></div></div></div><div class="finance-reel relative shrink-0 h-[318.4px] w-[141.6px] finance-side-reel hidden @min-[600px]:block"><div class="finance-reel-scale"><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateX(69.6px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(31.999999999999993px) translateY(50.4px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-4.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:99;transform:translateY(109.6px)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(31.999999999999993px) translateY(184.8px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-1.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-4.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:translateX(69.6px) translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/left-1.png"/></div></div></div><div class="flex min-w-0 flex-col items-center gap-y-40"><div class="flex flex-col items-center gap-y-16 text-center"><p class="text-title-2 min-768:text-title-1"><span class="text-text-secondary">Designing in fintech?<!-- --> </span><br/>Finance+ goes deeper.</p><p class="max-w-[489px] text-body text-text-secondary">Over 60 investment, banking, and crypto apps, including flows behind KYC walls and geo-locks. Available on Team &amp; Enterprise plans.</p></div><a href="/" class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-tertiary text-text-primary hover:bg-background-tertiary-hover active:bg-background-tertiary-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out"><span class="flex items-center justify-center gap-x-8"><span class="truncate">Explore Finance+</span></span></a></div><div class="finance-reel relative shrink-0 h-[318.4px] w-[141.6px] finance-side-reel hidden @min-[600px]:block"><div class="finance-reel-scale"><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateY(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(26.4px) translateY(184.8px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-4-cashapp.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:99;transform:translateX(42.4px) translateY(109.6px)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(26.4px) translateY(50.4px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-1.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-4-cashapp.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-1.png"/></div></div></div><div class="finance-reel relative shrink-0 h-[106.2px] w-[238.8px] min-768:h-[141.6px] min-768:w-[318.4px] @min-[600px]:hidden"><div class="finance-reel-scale"><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:translateX(246.39999999999998px) scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(184.8px) translateY(26.4px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-4-cashapp.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:99;transform:translateX(109.6px) translateY(42.4px)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(0px);opacity:1;z-index:83;transform:translateX(50.4px) translateY(26.4px) scale(0.8387096774193549)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:1;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-1.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-2.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-4-cashapp.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-5.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-3.png"/></div><div class="finance-icon absolute top-0 left-0 rounded-[30%] after:pointer-events-none after:absolute after:inset-0 after:rounded-[30%] after:shadow-logo-inset" style="width:99.2px;height:99.2px;filter:blur(2.756px);opacity:0;z-index:72;transform:scale(0.7258064516129032)"><img alt="" draggable="false" loading="lazy" decoding="async" data-nimg="fill" class="rounded-[30%] object-cover select-none" style="position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent" sizes="100px" src="/assets/images/finance-plus/right-1.png"/></div></div></div></div></div></section><section class="relative z-[2] flex h-[80vh] min-h-[640px] max-h-[800px] flex-col items-center justify-center gap-y-40 overflow-hidden bg-background-primary py-final-cta text-text-primary min-768:gap-y-64 min-1200:gap-y-80"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))] relative"><div data-final-cta-content="true" class="col-span-6 flex flex-col items-center gap-y-cta-row text-center min-768:col-span-8 min-1200:col-span-12 min-1200:col-start-3"><div class="flex flex-col items-center gap-y-cta-heading"><h2 class="text-wrap type-cta-title min-1200:max-w-[891px]">Find what works.<br/>Design what&#x27;s next.</h2><div class="flex max-w-[620px] flex-col gap-y-12 text-balance type-section-subtitle text-text-secondary"><p>Kern started in 2018 as Jiho&#x27;s Dropbox folder of screenshots. It&#x27;s still that folder at heart, just over 600,000 screens bigger.</p></div></div><div class="flex items-center gap-x-8"><a href="/" class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-inverse text-text-inverse hover:bg-background-inverse-hover active:bg-background-inverse-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out"><span class="flex items-center justify-center gap-x-8"><span class="truncate">Join for free</span></span></a><a href="/" class="relative rounded-full flex items-center justify-center h-44 text-body-bold px-16 bg-background-tertiary text-text-primary hover:bg-background-tertiary-hover active:bg-background-tertiary-hover focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] cursor-pointer transition-colors ease-out"><span class="flex items-center justify-center gap-x-8"><span class="truncate">See plans</span><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M15.9959 10.0005L3 10.0005" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path><path d="M9.73389 16.3179L15.6318 9.99866L9.73389 3.67945" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"></path></svg></span></a></div></div></div></section><!--$--><!--/$--></main><div id="page-floating-chrome" class="pointer-events-none sticky bottom-32 z-[3] h-0"></div><div class="relative z-[1]"><footer class="dark bg-background-primary text-text-primary pt-80 min-768:pt-160 [--grid-row-gap:40px] min-1200:[--grid-row-gap:120px]"><div class="mx-auto grid w-full max-w-(--breakpoint-min-1728) self-stretch px-20 grid-rows-[repeat(1,fit-content(100%))] gap-x-20 gap-y-[var(--grid-row-gap,200px)] grid-cols-[repeat(6,minmax(0,1fr))] min-768:grid-cols-[repeat(8,minmax(0,1fr))] min-1440:grid-cols-[repeat(16,minmax(0,1fr))] min-1200:grid-cols-[repeat(16,minmax(0,1fr))]" data-nosnippet="true"><div class="row-start-1 col-span-2 col-start-1 flex flex-col items-start gap-y-24 pb-24 min-768:pb-0 min-1200:col-start-2 min-1440:col-start-3"><svg viewBox="0 0 86 36" fill="currentColor" xmlns="http://www.w3.org/2000/svg" class="h-20 w-auto" aria-label="Kern"><title>Kern</title><text x="0" y="29" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="33" letter-spacing="-0.035em">Kern</text></svg></div><div class="flex flex-col gap-y-16 min-768:gap-y-20 row-start-2 col-span-3 col-start-1 min-768:row-start-1 min-768:col-span-3 min-768:col-start-3 min-1200:col-span-3 min-1200:col-start-7 min-1440:col-span-2 min-1440:col-start-9"><p class="text-compact text-text-secondary">Products</p><ul class="flex flex-col gap-y-8"><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Pricing</a></li><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Finance+<span class="inline-flex w-fit shrink-0 items-center justify-center px-8 py-[2px] rounded-full text-caption-bold text-text-primary bg-background-tertiary">New</span></a></li><li><a href="/docs" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">MCP<span class="inline-flex w-fit shrink-0 items-center justify-center px-8 py-[2px] rounded-full text-caption-bold text-text-primary bg-background-tertiary">New</span></a></li><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Changelog</a></li></ul></div><div class="flex flex-col gap-y-16 min-768:gap-y-20 row-[2/span_2] col-span-3 col-start-4 min-768:row-[1/span_2] min-768:col-span-3 min-768:col-start-6 min-1200:row-[1/span_1] min-1200:col-span-3 min-1200:col-start-10 min-1440:col-span-2 min-1440:col-start-11"><p class="text-compact text-text-secondary">Resources</p><ul class="flex flex-col gap-y-8"><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Blog</a></li><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Explore</a></li><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Colors</a></li><li><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary">Glossary</a></li><li><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary" target="_blank" rel="noreferrer">Merch</a></li></ul></div><div class="flex flex-col gap-y-16 min-768:gap-y-20 row-start-3 col-span-3 col-start-1 min-768:row-start-2 min-768:col-span-3 min-768:col-start-3 min-1200:row-start-1 min-1200:col-span-3 min-1200:col-start-13 min-1440:col-span-2 min-1440:col-start-13"><p class="text-compact text-text-secondary">Company</p><ul class="flex flex-col gap-y-8"><li><a href="mailto:support@kern.auxlo.xyz" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary" target="_blank" rel="noreferrer">Contact us</a></li><li><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary" target="_blank" rel="noreferrer">Careers</a></li><li><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex items-center gap-x-8 text-body text-text-primary" target="_blank" rel="noreferrer">Help center</a></li></ul></div><p class="row-start-5 col-span-6 col-start-1 text-compact text-text-secondary min-768:row-start-3 min-768:col-span-2 min-1200:row-start-2 min-1200:col-span-4 min-1200:col-start-2 min-1440:col-start-3">\xA9 Kern 2018\u20132026.</p><div class="row-start-4 col-span-6 col-start-1 flex flex-col items-start gap-y-20 text-compact text-text-secondary pt-24 min-768:pt-0 min-768:row-start-3 min-768:col-span-6 min-768:col-start-3 min-768:flex-row min-768:items-center min-768:gap-x-32 min-1200:row-start-2 min-1200:col-start-10 min-1440:col-span-4 min-1440:col-start-11"><div class="flex items-center gap-x-20"><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] whitespace-nowrap">Privacy</a><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] whitespace-nowrap">Terms</a><a href="/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] whitespace-nowrap">Copyright</a></div><span aria-hidden="true" class="hidden h-20 w-px shrink-0 bg-border-secondary min-768:block"></span><div class="flex items-center gap-x-20"><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex size-20 items-center justify-center" target="_blank" rel="noreferrer"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.98749 2.99072C9.98749 2.99072 16.2384 2.99059 17.7917 3.41461C18.2159 3.52967 18.6028 3.75385 18.9136 4.06464C19.2243 4.37539 19.4482 4.76203 19.5633 5.18616C19.9874 6.75209 20 10 20 10C20 10.0085 19.9993 13.2627 19.5764 14.8141C19.4614 15.2383 19.2374 15.6249 18.9267 15.9357C18.6159 16.2465 18.2291 16.4706 17.8049 16.5857C16.2512 17.0094 10 17.0093 10 17.0093C10 17.0093 3.74879 17.0094 2.19543 16.5854C1.77125 16.4703 1.38439 16.2461 1.07361 15.9354C0.762877 15.6246 0.538951 15.238 0.423889 14.8138C0.000693942 13.25 7.25361e-07 10.0085 0 10C0 10 0.000134266 6.75211 0.411072 5.19867C0.526127 4.77455 0.750062 4.3879 1.06079 4.07715C1.37158 3.76636 1.75843 3.54218 2.18262 3.42712C3.73501 3.00344 9.97744 2.99074 9.98749 2.99072ZM7.99774 13.0038L13.1836 10L7.99744 6.99615L7.99774 13.0038Z" fill="currentColor"></path></svg><span class="sr-only">YouTube</span></a><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex size-20 items-center justify-center" target="_blank" rel="noreferrer"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.6279 7.1123L15.1758 2H17.9365L11.9062 8.77734L19 18H13.4453L9.09473 12.4062L4.11719 18H1.35547L7.80566 10.751L1 2H6.69531L10.6279 7.1123ZM14.207 16.375H15.7363L5.86426 3.53906H4.22363L14.207 16.375Z" fill="currentColor"></path></svg><span class="sr-only">X (Twitter)</span></a><a href="https://kern.auxlo.xyz/" class="w-fit transition-opacity ease-out hover:opacity-80 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] flex size-20 items-center justify-center" target="_blank" rel="noreferrer"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M17.65 1H2.35C1.99196 1 1.64858 1.14223 1.39541 1.39541C1.14223 1.64858 1 1.99196 1 2.35V17.65C1 18.008 1.14223 18.3514 1.39541 18.6046C1.64858 18.8578 1.99196 19 2.35 19H17.65C18.008 19 18.3514 18.8578 18.6046 18.6046C18.8578 18.3514 19 18.008 19 17.65V2.35C19 1.99196 18.8578 1.64858 18.6046 1.39541C18.3514 1.14223 18.008 1 17.65 1ZM6.4 16.3H3.7V8.2H6.4V16.3ZM5.05 6.625C4.74056 6.61616 4.4406 6.51632 4.18758 6.33797C3.93456 6.15962 3.7397 5.91066 3.62737 5.6222C3.51503 5.33374 3.49019 5.01857 3.55595 4.71607C3.6217 4.41358 3.77515 4.13716 3.9971 3.92138C4.21906 3.70559 4.49968 3.55999 4.80391 3.50278C5.10814 3.44556 5.42248 3.47927 5.70766 3.59969C5.99284 3.7201 6.23622 3.92189 6.40737 4.17983C6.57853 4.43778 6.66987 4.74044 6.67 5.05C6.66289 5.47331 6.4885 5.8766 6.18495 6.17173C5.88139 6.46685 5.47335 6.62982 5.05 6.625ZM16.3 16.3H13.6V12.034C13.6 10.756 13.06 10.297 12.358 10.297C12.1522 10.3107 11.9511 10.3649 11.7663 10.4566C11.5815 10.5482 11.4166 10.6755 11.2811 10.831C11.1457 10.9866 11.0422 11.1674 10.9768 11.363C10.9114 11.5586 10.8853 11.7652 10.9 11.971C10.8955 12.0129 10.8955 12.0551 10.9 12.097V16.3H8.2V8.2H10.81V9.37C11.0733 8.9695 11.435 8.6433 11.8605 8.4227C12.286 8.2021 12.761 8.0944 13.24 8.11C14.635 8.11 16.264 8.884 16.264 11.404L16.3 16.3Z"></path></svg><span class="sr-only">LinkedIn</span></a></div></div></div><div class="relative w-full nCd3kq_stage"><div aria-hidden="true" class="pointer-events-none w-full nCd3kq_space"></div><div class="absolute inset-0 overflow-clip"><div class="absolute inset-x-0 bottom-0 nCd3kq_letters"><button type="button" aria-label="Drop app icons from the letter K" class="absolute top-0 bottom-0 cursor-pointer text-background-secondary focus-visible:rounded-8 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] focus-visible:outline-none" style="left:0%;width:30.82%" tabindex="0"><span class="absolute inset-y-0 block" style="left:0%;width:100%;transform-origin:bottom center"><span class="block h-full w-full" style="transform-origin:bottom center;opacity:0;transform:translateY(40%)"><svg viewBox="0 0 45 54" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="h-full w-full"><text x="50%" y="52" text-anchor="middle" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="70">K</text></svg></span></span></button><button type="button" aria-label="Drop app icons from the letter e" class="absolute top-0 bottom-0 cursor-pointer text-background-secondary focus-visible:rounded-8 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] focus-visible:outline-none" style="left:30.4%;width:26.03%" tabindex="0"><span class="absolute inset-y-0 block" style="left:0%;width:100%;transform-origin:bottom center"><span class="block h-full w-full" style="transform-origin:bottom center;opacity:0;transform:translateY(40%)"><svg viewBox="0 0 38 54" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="h-full w-full"><text x="50%" y="52" text-anchor="middle" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="70">e</text></svg></span></span></button><button type="button" aria-label="Drop app icons from the letter r" class="absolute top-0 bottom-0 cursor-pointer text-background-secondary focus-visible:rounded-8 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] focus-visible:outline-none" style="left:56.2%;width:17.12%" tabindex="0"><span class="absolute inset-y-0 block" style="left:0%;width:100%;transform-origin:bottom center"><span class="block h-full w-full" style="transform-origin:bottom center;opacity:0;transform:translateY(40%)"><svg viewBox="0 0 25 54" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="h-full w-full"><text x="50%" y="52" text-anchor="middle" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="70">r</text></svg></span></span></button><button type="button" aria-label="Drop app icons from the letter n" class="absolute top-0 bottom-0 cursor-pointer text-background-secondary focus-visible:rounded-8 focus-visible:ring-4 focus-visible:ring-[hsl(var(--blue-60)/50%)] focus-visible:outline-none" style="left:73.2%;width:26.03%" tabindex="0"><span class="absolute inset-y-0 block" style="left:0%;width:100%;transform-origin:bottom center"><span class="block h-full w-full" style="transform-origin:bottom center;opacity:0;transform:translateY(40%)"><svg viewBox="0 0 38 54" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="h-full w-full"><text x="50%" y="52" text-anchor="middle" font-family="saans, saans Fallback, sans-serif" font-weight="800" font-size="70">n</text></svg></span></span></button></div></div><div aria-hidden="true" class="pointer-events-none absolute inset-0" style="clip-path:inset(-100vh 0 0)"></div></div></footer></div></div>
<style id="kern-animation-patch">
  /* Shift header Kern logo 8px right */
  .KHjLKa_header a[href="https://kern.auxlo.xyz/"] > svg {
    margin-left: 8px;
  }
  /* Header CTA & mobile hamburger transitions */
  .KHjLKa_navCluster {
    transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .KHjLKa_stickyJoinCta {
    position: absolute;
    right: 0;
    top: 50%;
    transform: translateY(-50%) scale(0.94);
    opacity: 0;
    pointer-events: none;
    transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .KHjLKa_stickyJoinCta[data-visible="true"] {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(-50%) scale(1);
  }
  .KHjLKa_burgerLine {
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    transform-origin: center;
  }

  /* Hero title icon-slot swap transitions */
  .hero-icon-layer {
    transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1),
                filter 420ms cubic-bezier(0.22, 1, 0.36, 1),
                transform 460ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, filter, transform;
  }

  /* Problem section ticker marquee & card slide crossfades */
  @keyframes problem-ticker-scroll {
    from { transform: translate3d(0, 0, 0); }
    to { transform: translate3d(-50%, 0, 0); }
  }
  .problem-ticker-track {
    animation: problem-ticker-scroll 44s linear infinite;
    will-change: transform;
  }
  .problem-ticker-track:hover {
    animation-play-state: paused;
  }
  [data-problem-screen-card] > div {
    transition: opacity 520ms cubic-bezier(0.22, 1, 0.36, 1),
                transform 520ms cubic-bezier(0.22, 1, 0.36, 1),
                filter 520ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, transform, filter;
  }

  /* One Library bento card inner animations */
  .one-library-fade-layer {
    transition: opacity 520ms cubic-bezier(0.22, 1, 0.36, 1),
                transform 520ms cubic-bezier(0.22, 1, 0.36, 1),
                filter 520ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, transform, filter;
  }
  @keyframes one-library-flows-scroll {
    from { transform: translate3d(0, 0, 0); }
    to { transform: translate3d(-1204px, 0, 0); }
  }
  .one-library-flows-track.is-running {
    animation: one-library-flows-scroll 26s linear infinite;
    will-change: transform;
  }
  .one-library-tab-pill {
    transition: clip-path 520ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .one-library-tab-icon {
    transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* MCP compatible AI tool logos tooltip animation */
  @keyframes NGuRoW_nameInPatched {
    0% { opacity: 0; filter: blur(4px); transform: translate(calc(-50% + 18px)); }
    100% { opacity: 1; filter: blur(0); transform: translate(-50%); }
  }
  @keyframes NGuRoW_nameOutPatched {
    0% { opacity: 1; filter: blur(0); transform: translate(-50%); }
    100% { opacity: 0; filter: blur(4px); transform: translate(calc(-50% - 18px)); }
  }
  .YCexTG_logoSlot[data-active] .YCexTG_appName {
    opacity: 1;
    filter: blur(0);
    animation: 0.48s cubic-bezier(0.19, 1, 0.22, 1) both NGuRoW_nameInPatched;
  }
  .YCexTG_logoSlot .YCexTG_appName.is-leaving {
    animation: 0.4s cubic-bezier(0.19, 1, 0.22, 1) both NGuRoW_nameOutPatched;
  }

  /* MCP conversation shimmer, dots & sequence transitions */
  @keyframes y3oprG-shimmer {
    0% { background-position: 100% 0; }
    100% { background-position: -100% 0; }
  }
  @keyframes y3oprG-dot {
    0%, 60%, 100% { opacity: 0.25; transform: translateY(0); }
    30% { opacity: 1; transform: translateY(-1.5px); }
  }
  .y3oprG_shimmer {
    animation: 1.6s linear infinite y3oprG-shimmer;
  }
  .y3oprG_dots span {
    display: inline-block;
    animation: 1.2s ease-in-out infinite y3oprG-dot;
  }
  .y3oprG_dots span:nth-child(2) { animation-delay: 0.18s; }
  .y3oprG_dots span:nth-child(3) { animation-delay: 0.36s; }
  .y3oprG_animatable {
    transition: opacity 540ms cubic-bezier(0.22, 1, 0.36, 1),
                filter 540ms cubic-bezier(0.22, 1, 0.36, 1),
                transform 600ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, filter, transform;
  }

  /* Finance+ orbital reel icon transitions */
  .finance-icon {
    transition: transform 820ms cubic-bezier(0.22, 1, 0.36, 1),
                opacity 640ms cubic-bezier(0.22, 1, 0.36, 1),
                filter 720ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  
  /* Footer Kern wordmark aspect ratio matched to tight 146x54 letter grid */
  .nCd3kq_space {
    aspect-ratio: 146 / 54;
  }
  .nCd3kq_letters {
    aspect-ratio: 146 / 54;
  }
  .nCd3kq_letters button {
    color: hsl(0 0% 100% / 22%);
    transition: color 200ms ease;
  }
  .nCd3kq_letters button:hover,
  .nCd3kq_letters button:focus-visible {
    color: hsl(0 0% 100% / 36%);
  }
  @media (min-width: 1200px) {
    .nCd3kq_space {
      aspect-ratio: 146 / 28.08;
    }
  }

  /* Footer wordmark reveal & squish */
  .nCd3kq_letterInner {
    transition: opacity 650ms cubic-bezier(0.22, 1, 0.36, 1),
                transform 750ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, transform;
  }
  .nCd3kq_letterBounce {
    transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  .nCd3kq_droppedIcon {
    position: absolute;
    border-radius: 30%;
    overflow: hidden;
    pointer-events: none;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.14);
    will-change: transform, opacity;
  }

  @media (prefers-reduced-motion: reduce) {
    .KHjLKa_navCluster,
    .KHjLKa_stickyJoinCta,
    .KHjLKa_burgerLine,
    .hero-icon-layer,
    [data-problem-screen-card] > div,
    .one-library-fade-layer,
    .one-library-tab-pill,
    .one-library-tab-icon,
    .y3oprG_animatable,
    .finance-icon,
    .nCd3kq_letterInner,
    .nCd3kq_letterBounce {
      transition: none !important;
    }
    .problem-ticker-track,
    .one-library-flows-track.is-running,
    .y3oprG_shimmer,
    .y3oprG_dots span,
    .YCexTG_logoSlot[data-active] .YCexTG_appName,
    .YCexTG_logoSlot .YCexTG_appName.is-leaving {
      animation: none !important;
    }
  }
</style>
<script id="kern-animation-runtime">
(function () {
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setStyles(el, styles) {
    for (var k in styles) {
      if (Object.prototype.hasOwnProperty.call(styles, k)) {
        el.style[k] = styles[k];
      }
    }
  }

  /* ---------------------------------------------------------
   * 1. Header Scroll State, Hero CTA Dock & Mobile Burger
   * --------------------------------------------------------- */
  (function initHeader() {
    var header = document.querySelector('header.KHjLKa_header');
    if (!header) return;

    var primaryNav = header.querySelector('.KHjLKa_primaryNav');
    var heroCta = document.getElementById('hero-cta');
    var inertCtaWrap = primaryNav ? primaryNav.querySelector('[aria-hidden="true"][inert]') : null;
    var navCluster = inertCtaWrap ? inertCtaWrap.nextElementSibling : null;
    var stickyCta = null;

    if (inertCtaWrap && navCluster && heroCta) {
      navCluster.classList.add('KHjLKa_navCluster');
      stickyCta = document.createElement('div');
      stickyCta.className = 'KHjLKa_stickyJoinCta';
      stickyCta.setAttribute('data-visible', 'false');
      stickyCta.innerHTML = inertCtaWrap.innerHTML;
      var stickyLink = stickyCta.querySelector('a');
      if (stickyLink) stickyLink.removeAttribute('tabindex');
      inertCtaWrap.parentElement.appendChild(stickyCta);
    }

    function updateHeaderOnScroll() {
      var scrolled = window.scrollY > 8;
      header.setAttribute('data-scrolled', scrolled ? 'true' : 'false');

      if (stickyCta && navCluster && heroCta && inertCtaWrap) {
        var rect = heroCta.getBoundingClientRect();
        var shouldShowCta = rect.bottom < 72;
        if (shouldShowCta) {
          var w = inertCtaWrap.getBoundingClientRect().width || 120;
          navCluster.style.transform = 'translateX(-' + Math.round(w + 24) + 'px)';
          stickyCta.setAttribute('data-visible', 'true');
        } else {
          navCluster.style.transform = 'translateX(0px)';
          stickyCta.setAttribute('data-visible', 'false');
        }
      }
    }

    updateHeaderOnScroll();
    window.addEventListener('scroll', updateHeaderOnScroll, { passive: true });
    window.addEventListener('resize', updateHeaderOnScroll, { passive: true });

    var mobileBtn = header.querySelector('nav[aria-label="Mobile navigation"] button[aria-controls="mobile-nav-menu"]');
    if (mobileBtn) {
      var bars = mobileBtn.querySelectorAll('span > span');
      if (bars.length === 2) {
        bars[0].classList.add('KHjLKa_burgerLine');
        bars[1].classList.add('KHjLKa_burgerLine');
        bars[0].style.transform = 'translateY(-4px)';
        bars[1].style.transform = 'translateY(4px)';
        mobileBtn.addEventListener('click', function () {
          var open = header.getAttribute('data-mobile-open') === 'true';
          var next = !open;
          header.setAttribute('data-mobile-open', next ? 'true' : 'false');
          mobileBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
          mobileBtn.setAttribute('aria-label', next ? 'Close menu' : 'Open menu');
          if (next) {
            bars[0].style.transform = 'translateY(0) rotate(45deg)';
            bars[1].style.transform = 'translateY(0) rotate(-45deg)';
          } else {
            bars[0].style.transform = 'translateY(-4px)';
            bars[1].style.transform = 'translateY(4px)';
          }
        });
      }
    }
  })();

  /* ---------------------------------------------------------
   * 2. Hero Title App Icon Slots (#hero-title)
   * --------------------------------------------------------- */
  (function initHeroIcons() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('#hero-title .hero-icon-button'));
    if (!buttons.length) return;

    var slotStates = buttons.map(function (btn, slotIndex) {
      var layers = Array.prototype.slice.call(btn.querySelectorAll('.hero-icon-layer'));
      layers.forEach(function (layer, idx) {
        layer.style.zIndex = idx === 0 ? '2' : '0';
        layer.style.pointerEvents = idx === 0 ? 'auto' : 'none';
      });
      var state = {
        btn: btn,
        layers: layers,
        current: 0,
        pausedUntil: 0,
        slotIndex: slotIndex
      };

      function advance() {
        if (state.layers.length < 2) return;
        var prevIdx = state.current;
        var nextIdx = (prevIdx + 1) % state.layers.length;
        var prevLayer = state.layers[prevIdx];
        var nextLayer = state.layers[nextIdx];

        if (reducedMotion) {
          setStyles(prevLayer, { opacity: '0', filter: 'none', transform: 'none', zIndex: '0', pointerEvents: 'none' });
          setStyles(nextLayer, { opacity: '1', filter: 'none', transform: 'none', zIndex: '2', pointerEvents: 'auto' });
          state.current = nextIdx;
          return;
        }

        // Prepare incoming layer cleanly behind/above
        nextLayer.style.transition = 'none';
        setStyles(nextLayer, {
          opacity: '0',
          filter: 'blur(7px)',
          transform: 'scale(0.78)',
          zIndex: '2',
          pointerEvents: 'auto'
        });
        void nextLayer.offsetWidth;
        nextLayer.style.transition = '';

        // Animate swap
        prevLayer.style.zIndex = '1';
        prevLayer.style.pointerEvents = 'none';
        setStyles(prevLayer, {
          opacity: '0',
          filter: 'blur(7px)',
          transform: 'scale(1.12)'
        });
        setStyles(nextLayer, {
          opacity: '1',
          filter: 'blur(0px)',
          transform: 'scale(1)'
        });

        state.current = nextIdx;

        setTimeout(function () {
          if (state.current !== prevIdx) {
            prevLayer.style.transition = 'none';
            setStyles(prevLayer, { transform: 'scale(0.78)', zIndex: '0' });
            void prevLayer.offsetWidth;
            prevLayer.style.transition = '';
          }
        }, 480);
      }

      btn.addEventListener('click', function () {
        state.pausedUntil = Date.now() + 5000;
        advance();
      });
      btn.addEventListener('mouseenter', function () {
        state.pausedUntil = Date.now() + 2500;
      });

      state.advance = advance;
      return state;
    });

    if (!reducedMotion) {
      // Wait for initial hero-slot-open CSS animation (~1610ms + 440ms)
      setTimeout(function () {
        slotStates.forEach(function (st, i) {
          setTimeout(function () {
            if (Date.now() >= st.pausedUntil) st.advance();
            setInterval(function () {
              if (!document.hidden && Date.now() >= st.pausedUntil && window.scrollY < window.innerHeight * 1.2) {
                st.advance();
              }
            }, 3000);
          }, i * 380);
        });
      }, 2200);
    }
  })();

  /* ---------------------------------------------------------
   * 3. Section 4: Problem Search Prompt, Cards & Marquee
   * --------------------------------------------------------- */
  (function initProblemSection() {
    var copy = document.querySelector('.problem-ticker-copy');
    if (!copy || !copy.parentElement) return;
    var track = copy.parentElement;
    track.classList.add('problem-ticker-track');

    var section = copy.closest('section');
    if (!section) return;

    var promptAria = section.querySelector('span[aria-hidden="true"]');
    var srText = promptAria ? promptAria.nextElementSibling : null;
    var firstWordWrap = promptAria ? promptAria.querySelector('.whitespace-nowrap') : null;
    var caret = promptAria ? promptAria.lastElementChild : null;

    if (caret) {
      caret.classList.add('DIkPLa_caret');
    }

    var prompts = [
      'Joyful onboarding',
      'AI chat search',
      'Clean dashboards',
      'Editable profiles',
      'Multi-step forms'
    ];

    var copies = Array.prototype.slice.call(track.querySelectorAll('.problem-ticker-copy'));
    var cardGroups = copies.map(function (c) {
      return Array.prototype.slice.call(c.querySelectorAll('[data-problem-screen-card]'));
    });

    function setPromptText(str) {
      if (!firstWordWrap || !promptAria) return;
      var iconHolder = firstWordWrap.firstElementChild;
      var spaceIdx = str.indexOf(' ');
      var firstWord = spaceIdx === -1 ? str : str.slice(0, spaceIdx);
      var restText = spaceIdx === -1 ? '' : str.slice(spaceIdx);

      // Update text inside firstWordWrap without destroying iconHolder
      while (iconHolder && iconHolder.nextSibling) {
        firstWordWrap.removeChild(iconHolder.nextSibling);
      }
      firstWordWrap.appendChild(document.createTextNode(firstWord));

      // Update text node between firstWordWrap and caret
      while (firstWordWrap.nextSibling && firstWordWrap.nextSibling !== caret) {
        promptAria.removeChild(firstWordWrap.nextSibling);
      }
      if (restText) {
        promptAria.insertBefore(document.createTextNode(restText), caret);
      }
      if (srText) srText.textContent = str;
    }

    function showSlide(slideIdx) {
      cardGroups.forEach(function (cards) {
        cards.forEach(function (card, cardIdx) {
          var slides = Array.prototype.slice.call(card.children);
          var delay = (cardIdx % 8) * 45;
          slides.forEach(function (slide, sIdx) {
            slide.style.transitionDelay = delay + 'ms';
            if (sIdx === slideIdx) {
              slide.setAttribute('aria-hidden', 'false');
              setStyles(slide, {
                opacity: '1',
                transform: 'translateY(0px)',
                filter: 'blur(0px)'
              });
            } else {
              slide.setAttribute('aria-hidden', 'true');
              setStyles(slide, {
                opacity: '0',
                transform: 'translateY(16px)',
                filter: 'blur(4px)'
              });
            }
          });
        });
      });
    }

    if (reducedMotion) return;

    var inView = false;
    var activeIndex = 0;
    var timer = null;

    function runCycle() {
      if (!inView) return;
      var currentStr = prompts[activeIndex];
      var nextIndex = (activeIndex + 1) % prompts.length;
      var nextStr = prompts[nextIndex];
      var charPos = currentStr.length;

      function eraseStep() {
        if (!inView) return;
        if (charPos > 0) {
          charPos--;
          setPromptText(currentStr.slice(0, charPos));
          timer = setTimeout(eraseStep, 26);
        } else {
          showSlide(nextIndex);
          charPos = 0;
          timer = setTimeout(typeStep, 140);
        }
      }

      function typeStep() {
        if (!inView) return;
        if (charPos < nextStr.length) {
          charPos++;
          setPromptText(nextStr.slice(0, charPos));
          timer = setTimeout(typeStep, 44);
        } else {
          activeIndex = nextIndex;
          timer = setTimeout(runCycle, 2800);
        }
      }

      eraseStep();
    }

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !inView) {
          inView = true;
          clearTimeout(timer);
          timer = setTimeout(runCycle, 1800);
        } else if (!entry.isIntersecting && inView) {
          inView = false;
          clearTimeout(timer);
        }
      });
    }, { threshold: 0.1 });
    obs.observe(section);
  })();

  /* ---------------------------------------------------------
   * 4. Section 5: "One library for all your needs." Bento Grid
   * --------------------------------------------------------- */
  (function initOneLibrary() {
    var grid = document.querySelector('.one-library-grid');
    if (!grid) return;
    var items = Array.prototype.slice.call(grid.querySelectorAll('.one-library-item'));
    var revealed = false;

    function revealAll() {
      if (revealed) return;
      revealed = true;
      var hiddenNodes = Array.prototype.slice.call(grid.querySelectorAll('[style*="opacity:0"][style*="translateY(24px)"]'));
      hiddenNodes.forEach(function (el) {
        el.style.opacity = '1';
        el.style.transform = 'translateY(0px)';
      });
      var flowsTrack = grid.querySelector('div[style*="width:2408px"]');
      if (flowsTrack && !reducedMotion) {
        flowsTrack.classList.add('one-library-flows-track');
        setTimeout(function () {
          flowsTrack.classList.add('is-running');
        }, 900);
      }
    }

    if (reducedMotion) {
      revealAll();
      return;
    }

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          revealAll();
          obs.disconnect();
        }
      });
    }, { threshold: 0.1 });
    obs.observe(grid);

    // Card 0: Apps (3 stacked icon groups)
    if (items[0]) {
      var appStacks = Array.prototype.slice.call(items[0].querySelectorAll('div[style*="filter:drop-shadow"]'));
      appStacks.forEach(function (stack, sIdx) {
        var layers = Array.prototype.slice.call(stack.children);
        layers.forEach(function (l) { l.classList.add('one-library-fade-layer'); });
        var cur = 0;
        setTimeout(function () {
          setInterval(function () {
            if (!revealed || document.hidden) return;
            var prev = layers[cur];
            cur = (cur + 1) % layers.length;
            var next = layers[cur];
            setStyles(prev, { opacity: '0', filter: 'blur(7px)', transform: 'scale(0.78)' });
            setStyles(next, { opacity: '1', filter: 'blur(0px)', transform: 'scale(1)' });
          }, 2400);
        }, sIdx * 320);
      });
    }

    // Helper for stacked card layers (Sites, Screens, Animations)
    function initStackedCycle(itemEl, intervalMs) {
      if (!itemEl) return;
      var containers = Array.prototype.slice.call(itemEl.querySelectorAll('div.absolute.inset-0 > div.absolute.inset-0'));
      // Fallback: direct children of the inner wrapper
      if (containers.length < 2) {
        var holder = itemEl.querySelector('div[style*="transition:opacity"] > div.absolute.inset-0');
        if (holder) containers = Array.prototype.slice.call(holder.children);
      }
      if (containers.length < 2) return;
      containers.forEach(function (c) { c.classList.add('one-library-fade-layer'); });
      var cur = 0;
      setInterval(function () {
        if (!revealed || document.hidden) return;
        var prev = containers[cur];
        cur = (cur + 1) % containers.length;
        var next = containers[cur];
        setStyles(prev, { opacity: '0', transform: 'translateY(8px) scale(0.97)' });
        setStyles(next, { opacity: '1', transform: 'translateY(0px) scale(1)' });
      }, intervalMs);
    }

    initStackedCycle(items[1], 2700); // Sites
    initStackedCycle(items[2], 2200); // Screens
    initStackedCycle(items[4], 2500); // Animations

    // Card 5: UI Elements sliding pill tab bar
    if (items[5]) {
      var pill = items[5].querySelector('div[style*="clip-path"]');
      var tabBar = pill ? pill.parentElement : null;
      var searchWrap = tabBar ? tabBar.nextElementSibling : null;
      if (pill && tabBar) {
        pill.classList.add('one-library-tab-pill');
        var tabIcons = Array.prototype.slice.call(tabBar.querySelectorAll('img'));
        tabIcons.forEach(function (img) { img.classList.add('one-library-tab-icon'); });
        var searchIcon = searchWrap ? searchWrap.querySelector('img') : null;
        if (searchIcon) searchIcon.classList.add('one-library-tab-icon');

        var clips = [
          'inset(0 75% 0 0 round 999px)',
          'inset(0 50% 0 25% round 999px)',
          'inset(0 25% 0 50% round 999px)',
          'inset(0 0% 0 75% round 999px)'
        ];
        var tabIdx = 0;
        function activateTab(idx) {
          pill.style.clipPath = clips[idx];
          pill.style.webkitClipPath = clips[idx];
          tabIcons.forEach(function (img, i) {
            img.style.transform = i === idx ? 'scale(1.1)' : 'scale(0.94)';
            img.style.opacity = i === idx ? '1' : '0.6';
          });
        }
        activateTab(0);
        setInterval(function () {
          if (!revealed || document.hidden) return;
          tabIdx = (tabIdx + 1) % 4;
          activateTab(tabIdx);
          if (tabIdx === 0 && searchIcon) {
            searchIcon.style.transform = 'scale(1.16)';
            setTimeout(function () { searchIcon.style.transform = 'scale(1)'; }, 320);
          }
        }, 1450);
      }
    }
  })();

  /* ---------------------------------------------------------
   * 5. Section 6: MCP Logos & AI Agent Conversation
   * --------------------------------------------------------- */
  (function initMcpSection() {
    var logoSlots = Array.prototype.slice.call(document.querySelectorAll('.YCexTG_logoSlot'));
    logoSlots.forEach(function (slot) {
      var label = slot.querySelector('[data-app-name]');
      function activate() {
        logoSlots.forEach(function (other) {
          if (other !== slot) other.removeAttribute('data-active');
        });
        if (label) label.classList.remove('is-leaving');
        slot.setAttribute('data-active', 'true');
      }
      function deactivate() {
        slot.removeAttribute('data-active');
        if (label && !reducedMotion) {
          label.classList.add('is-leaving');
        }
      }
      if (label) {
        label.addEventListener('animationend', function () {
          label.classList.remove('is-leaving');
        });
      }
      slot.addEventListener('pointerenter', activate);
      slot.addEventListener('pointerleave', deactivate);
      slot.addEventListener('focus', activate);
      slot.addEventListener('blur', deactivate);
    });

    var conv = document.querySelector('.y3oprG_conversation');
    if (!conv) return;

    var promptStageWrap = conv.children[0];
    var promptFadeA = promptStageWrap ? promptStageWrap.firstElementChild : null;
    var promptFadeB = promptFadeA ? promptFadeA.firstElementChild : null;
    var response = conv.querySelector('.y3oprG_response');
    var thinkingMsg = response ? response.children[0] : null;
    var foundMsg = response ? response.children[1] : null;
    var labels = thinkingMsg ? Array.prototype.slice.call(thinkingMsg.querySelectorAll('.y3oprG_label')) : [];
    var screens = Array.prototype.slice.call(conv.querySelectorAll('.y3oprG_screen'));

    [promptStageWrap, promptFadeA, promptFadeB, response, thinkingMsg, foundMsg].concat(labels, screens).forEach(function (el) {
      if (el) el.classList.add('y3oprG_animatable');
    });

    function showFinalImmediate() {
      if (promptStageWrap) promptStageWrap.style.transform = 'translateY(0px)';
      if (promptFadeA) setStyles(promptFadeA, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      if (promptFadeB) setStyles(promptFadeB, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      if (response) setStyles(response, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      if (thinkingMsg) setStyles(thinkingMsg, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(-6px)' });
      if (foundMsg) setStyles(foundMsg, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      screens.forEach(function (scr) {
        setStyles(scr, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      });
    }

    if (reducedMotion) {
      showFinalImmediate();
      return;
    }

    function resetConv() {
      if (promptStageWrap) promptStageWrap.style.transform = 'translateY(28px)';
      if (promptFadeA) setStyles(promptFadeA, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(8px)' });
      if (promptFadeB) setStyles(promptFadeB, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(12px)' });
      if (response) setStyles(response, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(8px)' });
      if (thinkingMsg) setStyles(thinkingMsg, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      if (foundMsg) setStyles(foundMsg, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(8px)' });
      if (labels[0]) setStyles(labels[0], { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      if (labels[1]) setStyles(labels[1], { opacity: '0', filter: 'blur(4px)', transform: 'translateY(4px)' });
      screens.forEach(function (scr) {
        scr.style.transitionDelay = '0ms';
        setStyles(scr, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(16px)' });
      });
    }

    var mcpTimers = [];
    var mcpInView = false;

    function clearMcpTimers() {
      while (mcpTimers.length) clearTimeout(mcpTimers.pop());
    }

    function playMcpSequence() {
      clearMcpTimers();
      if (!mcpInView) return;
      resetConv();
      void conv.offsetWidth;

      mcpTimers.push(setTimeout(function () {
        if (promptFadeA) setStyles(promptFadeA, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
        if (promptFadeB) setStyles(promptFadeB, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      }, 60));

      mcpTimers.push(setTimeout(function () {
        if (promptStageWrap) promptStageWrap.style.transform = 'translateY(0px)';
        if (response) setStyles(response, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      }, 750));

      mcpTimers.push(setTimeout(function () {
        if (labels[0]) setStyles(labels[0], { opacity: '0', filter: 'blur(4px)', transform: 'translateY(-4px)' });
        if (labels[1]) setStyles(labels[1], { opacity: '1', filter: 'blur(0px)', transform: 'none' });
      }, 2050));

      mcpTimers.push(setTimeout(function () {
        if (thinkingMsg) setStyles(thinkingMsg, { opacity: '0', filter: 'blur(4px)', transform: 'translateY(-6px)' });
        if (foundMsg) setStyles(foundMsg, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
        screens.forEach(function (scr, idx) {
          scr.style.transitionDelay = (idx * 85) + 'ms';
          setStyles(scr, { opacity: '1', filter: 'blur(0px)', transform: 'none' });
        });
      }, 3350));

      mcpTimers.push(setTimeout(function () {
        if (!mcpInView) return;
        playMcpSequence();
      }, 8800));
    }

    var mcpObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !mcpInView) {
          mcpInView = true;
          playMcpSequence();
        } else if (!entry.isIntersecting && mcpInView) {
          mcpInView = false;
          clearMcpTimers();
        }
      });
    }, { threshold: 0.2 });
    mcpObs.observe(conv);
  })();

  /* ---------------------------------------------------------
   * 6. Section 8: Finance+ Orbital Reels (.finance-reel)
   * --------------------------------------------------------- */
  (function initFinanceReels() {
    if (reducedMotion) return;
    var reels = Array.prototype.slice.call(document.querySelectorAll('.finance-reel'));
    if (!reels.length) return;

    var reelInstances = reels.map(function (reel) {
      var icons = Array.prototype.slice.call(reel.querySelectorAll('.finance-icon'));
      if (icons.length < 6) return null;

      // Read the exact 5 orbital station coordinates directly from initial SSR DOM [0..4]
      var stations = icons.slice(0, 5).map(function (el) {
        return {
          transform: el.style.transform || 'none',
          filter: el.style.filter || 'blur(0px)',
          zIndex: el.style.zIndex || '72',
          opacity: '1'
        };
      });
      var entryStaging = {
        transform: stations[4].transform,
        filter: stations[4].filter,
        zIndex: '72',
        opacity: '0'
      };
      var exitStaging = {
        transform: stations[0].transform,
        filter: stations[0].filter,
        zIndex: '72',
        opacity: '0'
      };

      var head = 0;
      var N = icons.length;

      function step() {
        var outgoing = icons[head % N];
        // Move exiting icon (slot 0) out at exitStaging
        outgoing.style.zIndex = exitStaging.zIndex;
        outgoing.style.opacity = '0';
        outgoing.style.filter = exitStaging.filter;
        outgoing.style.transform = exitStaging.transform;

        // Advance active window by 1
        head = (head + 1) % N;
        for (var s = 0; s < 5; s++) {
          var icon = icons[(head + s) % N];
          var st = stations[s];
          icon.style.zIndex = st.zIndex;
          icon.style.opacity = st.opacity;
          icon.style.filter = st.filter;
          icon.style.transform = st.transform;
        }

        // After transition settles, move the hidden outgoing icon back to entryStaging silently
        setTimeout(function () {
          outgoing.style.transition = 'none';
          outgoing.style.zIndex = entryStaging.zIndex;
          outgoing.style.opacity = '0';
          outgoing.style.filter = entryStaging.filter;
          outgoing.style.transform = entryStaging.transform;
          void outgoing.offsetWidth;
          outgoing.style.transition = '';
        }, 850);
      }

      return { reel: reel, step: step };
    }).filter(Boolean);

    var financeSection = reels[0].closest('section');
    var inView = false;
    var intervalId = null;

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !inView) {
          inView = true;
          clearInterval(intervalId);
          intervalId = setInterval(function () {
            if (!document.hidden && inView) {
              reelInstances.forEach(function (inst) { inst.step(); });
            }
          }, 2200);
        } else if (!entry.isIntersecting && inView) {
          inView = false;
          clearInterval(intervalId);
        }
      });
    }, { threshold: 0.1 });
    if (financeSection) obs.observe(financeSection);
  })();

  /* ---------------------------------------------------------
   * 7. Section 10: Footer Kern Wordmark & Icon Drop
   * --------------------------------------------------------- */
  (function initFooterWordmark() {
    var stage = document.querySelector('.nCd3kq_stage');
    if (!stage) return;

    var letterButtons = Array.prototype.slice.call(stage.querySelectorAll('.nCd3kq_letters button'));
    var letterInners = letterButtons.map(function (btn) {
      var outer = btn.firstElementChild;
      var inner = outer ? outer.firstElementChild : null;
      if (outer) outer.classList.add('nCd3kq_letterBounce');
      if (inner) inner.classList.add('nCd3kq_letterInner');
      return { btn: btn, outer: outer, inner: inner };
    });

    function revealLetters() {
      letterInners.forEach(function (item, idx) {
        if (!item.inner) return;
        item.inner.style.transitionDelay = reducedMotion ? '0ms' : (idx * 70) + 'ms';
        item.inner.style.opacity = '1';
        item.inner.style.transform = 'translateY(0%)';
      });
    }

    if (reducedMotion) {
      revealLetters();
    } else {
      var revealed = false;
      function triggerReveal() {
        if (revealed) return;
        revealed = true;
        revealLetters();
      }
      function checkVisibility() {
        var rect = stage.getBoundingClientRect();
        if (rect.top <= (window.innerHeight || document.documentElement.clientHeight) + 120) {
          triggerReveal();
          window.removeEventListener('scroll', checkVisibility);
        }
      }
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            triggerReveal();
            obs.disconnect();
            window.removeEventListener('scroll', checkVisibility);
          }
        });
      }, { threshold: 0, rootMargin: '150px 0px' });
      obs.observe(stage);
      window.addEventListener('scroll', checkVisibility, { passive: true });
      checkVisibility();
    }

    // Collect app icon URLs already present in hero icons
    var iconUrls = Array.prototype.slice.call(document.querySelectorAll('#hero-title .hero-icon-layer img'))
      .map(function (img) { return img.getAttribute('src'); })
      .filter(Boolean);
    var dropLayer = stage.querySelector('div[style*="clip-path:inset(-100vh"]');

    if (dropLayer && iconUrls.length) {
      letterButtons.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          var outer = letterInners[idx] && letterInners[idx].outer;
          if (outer && !reducedMotion) {
            outer.style.transform = 'scaleY(0.9)';
            setTimeout(function () { outer.style.transform = 'scaleY(1.03)'; }, 120);
            setTimeout(function () { outer.style.transform = 'scaleY(1)'; }, 260);
          }

          var stageRect = stage.getBoundingClientRect();
          var btnRect = btn.getBoundingClientRect();
          var originX = (btnRect.left - stageRect.left) + btnRect.width * 0.5;
          var originY = (btnRect.top - stageRect.top) + btnRect.height * 0.15;
          var floorY = stageRect.height - 44;
          var count = reducedMotion ? 1 : 3;

          for (var i = 0; i < count; i++) {
            (function () {
              var size = Math.max(32, Math.min(54, Math.round(stageRect.width * 0.036)));
              var el = document.createElement('div');
              el.className = 'nCd3kq_droppedIcon';
              el.style.width = size + 'px';
              el.style.height = size + 'px';
              el.style.left = '0px';
              el.style.top = '0px';

              var img = document.createElement('img');
              img.src = iconUrls[Math.floor(Math.random() * iconUrls.length)];
              img.alt = '';
              img.draggable = false;
              img.style.width = '100%';
              img.style.height = '100%';
              img.style.objectFit = 'cover';
              el.appendChild(img);
              dropLayer.appendChild(el);

              if (reducedMotion) {
                el.style.transform = 'translate3d(' + (originX - size / 2) + 'px, ' + (floorY - size / 2) + 'px, 0)';
                setTimeout(function () { el.remove(); }, 1800);
                return;
              }

              var x = originX - size / 2 + (Math.random() - 0.5) * 28;
              var y = originY - 110 - Math.random() * 45;
              var vx = (Math.random() - 0.5) * 240;
              var vy = -120 - Math.random() * 140;
              var rot = (Math.random() - 0.5) * 35;
              var vrot = (Math.random() - 0.5) * 220;
              var gravity = 1550;
              var last = performance.now();
              var bounces = 0;
              var settledAt = 0;

              function tick(now) {
                var dt = Math.min(0.033, (now - last) / 1000);
                last = now;
                vy += gravity * dt;
                x += vx * dt;
                y += vy * dt;
                rot += vrot * dt;

                if (y >= floorY - size) {
                  y = floorY - size;
                  if (Math.abs(vy) > 95 && bounces < 3) {
                    vy = -vy * 0.45;
                    vx *= 0.78;
                    vrot *= 0.65;
                    bounces++;
                  } else {
                    vy = 0;
                    vx *= 0.92;
                    vrot *= 0.85;
                    if (!settledAt) settledAt = now;
                  }
                }

                var alpha = 1;
                if (settledAt && now - settledAt > 1200) {
                  alpha = Math.max(0, 1 - (now - settledAt - 1200) / 500);
                }

                el.style.opacity = String(alpha);
                el.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0) rotate(' + rot.toFixed(1) + 'deg)';

                if (alpha <= 0) {
                  el.remove();
                  return;
                }
                requestAnimationFrame(tick);
              }
              requestAnimationFrame(tick);
            })();
          }
        });
      });
    }
  })();
})();
</script>
</body></html>`;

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

// node_modules/pako/dist/pako.esm.mjs
var Z_FIXED$1 = 4;
var Z_BINARY = 0;
var Z_TEXT = 1;
var Z_UNKNOWN$1 = 2;
function zero$1(buf) {
  let len = buf.length;
  while (--len >= 0) {
    buf[len] = 0;
  }
}
var STORED_BLOCK = 0;
var STATIC_TREES = 1;
var DYN_TREES = 2;
var MIN_MATCH$1 = 3;
var MAX_MATCH$1 = 258;
var LENGTH_CODES$1 = 29;
var LITERALS$1 = 256;
var L_CODES$1 = LITERALS$1 + 1 + LENGTH_CODES$1;
var D_CODES$1 = 30;
var BL_CODES$1 = 19;
var HEAP_SIZE$1 = 2 * L_CODES$1 + 1;
var MAX_BITS$1 = 15;
var Buf_size = 16;
var MAX_BL_BITS = 7;
var END_BLOCK = 256;
var REP_3_6 = 16;
var REPZ_3_10 = 17;
var REPZ_11_138 = 18;
var extra_lbits = (
  /* extra bits for each length code */
  new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0])
);
var extra_dbits = (
  /* extra bits for each distance code */
  new Uint8Array([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13])
);
var extra_blbits = (
  /* extra bits for each bit length code */
  new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 7])
);
var bl_order = new Uint8Array([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var DIST_CODE_LEN = 512;
var static_ltree = new Array((L_CODES$1 + 2) * 2);
zero$1(static_ltree);
var static_dtree = new Array(D_CODES$1 * 2);
zero$1(static_dtree);
var _dist_code = new Array(DIST_CODE_LEN);
zero$1(_dist_code);
var _length_code = new Array(MAX_MATCH$1 - MIN_MATCH$1 + 1);
zero$1(_length_code);
var base_length = new Array(LENGTH_CODES$1);
zero$1(base_length);
var base_dist = new Array(D_CODES$1);
zero$1(base_dist);
function StaticTreeDesc(static_tree, extra_bits, extra_base, elems, max_length) {
  this.static_tree = static_tree;
  this.extra_bits = extra_bits;
  this.extra_base = extra_base;
  this.elems = elems;
  this.max_length = max_length;
  this.has_stree = static_tree && static_tree.length;
}
var static_l_desc;
var static_d_desc;
var static_bl_desc;
function TreeDesc(dyn_tree, stat_desc) {
  this.dyn_tree = dyn_tree;
  this.max_code = 0;
  this.stat_desc = stat_desc;
}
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
  send_bits(
    s,
    tree[c * 2],
    tree[c * 2 + 1]
    /*.Len*/
  );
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
  for (bits = 0; bits <= MAX_BITS$1; bits++) {
    s.bl_count[bits] = 0;
  }
  tree[s.heap[s.heap_max] * 2 + 1] = 0;
  for (h = s.heap_max + 1; h < HEAP_SIZE$1; h++) {
    n = s.heap[h];
    bits = tree[tree[n * 2 + 1] * 2 + 1] + 1;
    if (bits > max_length) {
      bits = max_length;
      overflow++;
    }
    tree[n * 2 + 1] = bits;
    if (n > max_code) {
      continue;
    }
    s.bl_count[bits]++;
    xbits = 0;
    if (n >= base) {
      xbits = extra[n - base];
    }
    f = tree[n * 2];
    s.opt_len += f * (bits + xbits);
    if (has_stree) {
      s.static_len += f * (stree[n * 2 + 1] + xbits);
    }
  }
  if (overflow === 0) {
    return;
  }
  do {
    bits = max_length - 1;
    while (s.bl_count[bits] === 0) {
      bits--;
    }
    s.bl_count[bits]--;
    s.bl_count[bits + 1] += 2;
    s.bl_count[max_length]--;
    overflow -= 2;
  } while (overflow > 0);
  for (bits = max_length; bits !== 0; bits--) {
    n = s.bl_count[bits];
    while (n !== 0) {
      m = s.heap[--h];
      if (m > max_code) {
        continue;
      }
      if (tree[m * 2 + 1] !== bits) {
        s.opt_len += (bits - tree[m * 2 + 1]) * tree[m * 2];
        tree[m * 2 + 1] = bits;
      }
      n--;
    }
  }
};
var gen_codes = (tree, max_code, bl_count) => {
  const next_code = new Array(MAX_BITS$1 + 1);
  let code = 0;
  let bits;
  let n;
  for (bits = 1; bits <= MAX_BITS$1; bits++) {
    code = code + bl_count[bits - 1] << 1;
    next_code[bits] = code;
  }
  for (n = 0; n <= max_code; n++) {
    let len = tree[n * 2 + 1];
    if (len === 0) {
      continue;
    }
    tree[n * 2] = bi_reverse(next_code[len]++, len);
  }
};
var tr_static_init = () => {
  let n;
  let bits;
  let length;
  let code;
  let dist;
  const bl_count = new Array(MAX_BITS$1 + 1);
  length = 0;
  for (code = 0; code < LENGTH_CODES$1 - 1; code++) {
    base_length[code] = length;
    for (n = 0; n < 1 << extra_lbits[code]; n++) {
      _length_code[length++] = code;
    }
  }
  _length_code[length - 1] = code;
  dist = 0;
  for (code = 0; code < 16; code++) {
    base_dist[code] = dist;
    for (n = 0; n < 1 << extra_dbits[code]; n++) {
      _dist_code[dist++] = code;
    }
  }
  dist >>= 7;
  for (; code < D_CODES$1; code++) {
    base_dist[code] = dist << 7;
    for (n = 0; n < 1 << extra_dbits[code] - 7; n++) {
      _dist_code[256 + dist++] = code;
    }
  }
  for (bits = 0; bits <= MAX_BITS$1; bits++) {
    bl_count[bits] = 0;
  }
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
  gen_codes(static_ltree, L_CODES$1 + 1, bl_count);
  for (n = 0; n < D_CODES$1; n++) {
    static_dtree[n * 2 + 1] = 5;
    static_dtree[n * 2] = bi_reverse(n, 5);
  }
  static_l_desc = new StaticTreeDesc(static_ltree, extra_lbits, LITERALS$1 + 1, L_CODES$1, MAX_BITS$1);
  static_d_desc = new StaticTreeDesc(static_dtree, extra_dbits, 0, D_CODES$1, MAX_BITS$1);
  static_bl_desc = new StaticTreeDesc(new Array(0), extra_blbits, 0, BL_CODES$1, MAX_BL_BITS);
};
var init_block = (s) => {
  let n;
  for (n = 0; n < L_CODES$1; n++) {
    s.dyn_ltree[n * 2] = 0;
  }
  for (n = 0; n < D_CODES$1; n++) {
    s.dyn_dtree[n * 2] = 0;
  }
  for (n = 0; n < BL_CODES$1; n++) {
    s.bl_tree[n * 2] = 0;
  }
  s.dyn_ltree[END_BLOCK * 2] = 1;
  s.opt_len = s.static_len = 0;
  s.sym_next = s.matches = 0;
};
var bi_windup = (s) => {
  if (s.bi_valid > 8) {
    put_short(s, s.bi_buf);
  } else if (s.bi_valid > 0) {
    s.pending_buf[s.pending++] = s.bi_buf;
  }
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
    if (j < s.heap_len && smaller(tree, s.heap[j + 1], s.heap[j], s.depth)) {
      j++;
    }
    if (smaller(tree, v, s.heap[j], s.depth)) {
      break;
    }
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
  if (s.sym_next !== 0) {
    do {
      dist = s.pending_buf[s.sym_buf + sx++] & 255;
      dist += (s.pending_buf[s.sym_buf + sx++] & 255) << 8;
      lc = s.pending_buf[s.sym_buf + sx++];
      if (dist === 0) {
        send_code(s, lc, ltree);
      } else {
        code = _length_code[lc];
        send_code(s, code + LITERALS$1 + 1, ltree);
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
  }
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
  for (n = 0; n < elems; n++) {
    if (tree[n * 2] !== 0) {
      s.heap[++s.heap_len] = max_code = n;
      s.depth[n] = 0;
    } else {
      tree[n * 2 + 1] = 0;
    }
  }
  while (s.heap_len < 2) {
    node = s.heap[++s.heap_len] = max_code < 2 ? ++max_code : 0;
    tree[node * 2] = 1;
    s.depth[node] = 0;
    s.opt_len--;
    if (has_stree) {
      s.static_len -= stree[node * 2 + 1];
    }
  }
  desc.max_code = max_code;
  for (n = s.heap_len >> 1; n >= 1; n--) {
    pqdownheap(s, tree, n);
  }
  node = elems;
  do {
    n = s.heap[
      1
      /*SMALLEST*/
    ];
    s.heap[
      1
      /*SMALLEST*/
    ] = s.heap[s.heap_len--];
    pqdownheap(
      s,
      tree,
      1
      /*SMALLEST*/
    );
    m = s.heap[
      1
      /*SMALLEST*/
    ];
    s.heap[--s.heap_max] = n;
    s.heap[--s.heap_max] = m;
    tree[node * 2] = tree[n * 2] + tree[m * 2];
    s.depth[node] = (s.depth[n] >= s.depth[m] ? s.depth[n] : s.depth[m]) + 1;
    tree[n * 2 + 1] = tree[m * 2 + 1] = node;
    s.heap[
      1
      /*SMALLEST*/
    ] = node++;
    pqdownheap(
      s,
      tree,
      1
      /*SMALLEST*/
    );
  } while (s.heap_len >= 2);
  s.heap[--s.heap_max] = s.heap[
    1
    /*SMALLEST*/
  ];
  gen_bitlen(s, desc);
  gen_codes(tree, max_code, s.bl_count);
};
var scan_tree = (s, tree, max_code) => {
  let n;
  let prevlen = -1;
  let curlen;
  let nextlen = tree[0 * 2 + 1];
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
    if (++count < max_count && curlen === nextlen) {
      continue;
    } else if (count < min_count) {
      s.bl_tree[curlen * 2] += count;
    } else if (curlen !== 0) {
      if (curlen !== prevlen) {
        s.bl_tree[curlen * 2]++;
      }
      s.bl_tree[REP_3_6 * 2]++;
    } else if (count <= 10) {
      s.bl_tree[REPZ_3_10 * 2]++;
    } else {
      s.bl_tree[REPZ_11_138 * 2]++;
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
var send_tree = (s, tree, max_code) => {
  let n;
  let prevlen = -1;
  let curlen;
  let nextlen = tree[0 * 2 + 1];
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
    if (++count < max_count && curlen === nextlen) {
      continue;
    } else if (count < min_count) {
      do {
        send_code(s, curlen, s.bl_tree);
      } while (--count !== 0);
    } else if (curlen !== 0) {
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
  for (max_blindex = BL_CODES$1 - 1; max_blindex >= 3; max_blindex--) {
    if (s.bl_tree[bl_order[max_blindex] * 2 + 1] !== 0) {
      break;
    }
  }
  s.opt_len += 3 * (max_blindex + 1) + 5 + 5 + 4;
  return max_blindex;
};
var send_all_trees = (s, lcodes, dcodes, blcodes) => {
  let rank2;
  send_bits(s, lcodes - 257, 5);
  send_bits(s, dcodes - 1, 5);
  send_bits(s, blcodes - 4, 4);
  for (rank2 = 0; rank2 < blcodes; rank2++) {
    send_bits(s, s.bl_tree[bl_order[rank2] * 2 + 1], 3);
  }
  send_tree(s, s.dyn_ltree, lcodes - 1);
  send_tree(s, s.dyn_dtree, dcodes - 1);
};
var detect_data_type = (s) => {
  let block_mask = 4093624447;
  let n;
  for (n = 0; n <= 31; n++, block_mask >>>= 1) {
    if (block_mask & 1 && s.dyn_ltree[n * 2] !== 0) {
      return Z_BINARY;
    }
  }
  if (s.dyn_ltree[9 * 2] !== 0 || s.dyn_ltree[10 * 2] !== 0 || s.dyn_ltree[13 * 2] !== 0) {
    return Z_TEXT;
  }
  for (n = 32; n < LITERALS$1; n++) {
    if (s.dyn_ltree[n * 2] !== 0) {
      return Z_TEXT;
    }
  }
  return Z_BINARY;
};
var static_init_done = false;
var _tr_init$1 = (s) => {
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
var _tr_stored_block$1 = (s, buf, stored_len, last) => {
  send_bits(s, (STORED_BLOCK << 1) + (last ? 1 : 0), 3);
  bi_windup(s);
  put_short(s, stored_len);
  put_short(s, ~stored_len);
  if (stored_len) {
    s.pending_buf.set(s.window.subarray(buf, buf + stored_len), s.pending);
  }
  s.pending += stored_len;
};
var _tr_align$1 = (s) => {
  send_bits(s, STATIC_TREES << 1, 3);
  send_code(s, END_BLOCK, static_ltree);
  bi_flush(s);
};
var _tr_flush_block$1 = (s, buf, stored_len, last) => {
  let opt_lenb, static_lenb;
  let max_blindex = 0;
  if (s.level > 0) {
    if (s.strm.data_type === Z_UNKNOWN$1) {
      s.strm.data_type = detect_data_type(s);
    }
    build_tree(s, s.l_desc);
    build_tree(s, s.d_desc);
    max_blindex = build_bl_tree(s);
    opt_lenb = s.opt_len + 3 + 7 >>> 3;
    static_lenb = s.static_len + 3 + 7 >>> 3;
    if (static_lenb <= opt_lenb) {
      opt_lenb = static_lenb;
    }
  } else {
    opt_lenb = static_lenb = stored_len + 5;
  }
  if (stored_len + 4 <= opt_lenb && buf !== -1) {
    _tr_stored_block$1(s, buf, stored_len, last);
  } else if (s.strategy === Z_FIXED$1 || static_lenb === opt_lenb) {
    send_bits(s, (STATIC_TREES << 1) + (last ? 1 : 0), 3);
    compress_block(s, static_ltree, static_dtree);
  } else {
    send_bits(s, (DYN_TREES << 1) + (last ? 1 : 0), 3);
    send_all_trees(s, s.l_desc.max_code + 1, s.d_desc.max_code + 1, max_blindex + 1);
    compress_block(s, s.dyn_ltree, s.dyn_dtree);
  }
  init_block(s);
  if (last) {
    bi_windup(s);
  }
};
var _tr_tally$1 = (s, dist, lc) => {
  s.pending_buf[s.sym_buf + s.sym_next++] = dist;
  s.pending_buf[s.sym_buf + s.sym_next++] = dist >> 8;
  s.pending_buf[s.sym_buf + s.sym_next++] = lc;
  if (dist === 0) {
    s.dyn_ltree[lc * 2]++;
  } else {
    s.matches++;
    dist--;
    s.dyn_ltree[(_length_code[lc] + LITERALS$1 + 1) * 2]++;
    s.dyn_dtree[d_code(dist) * 2]++;
  }
  return s.sym_next === s.sym_end;
};
var _tr_init_1 = _tr_init$1;
var _tr_stored_block_1 = _tr_stored_block$1;
var _tr_flush_block_1 = _tr_flush_block$1;
var _tr_tally_1 = _tr_tally$1;
var _tr_align_1 = _tr_align$1;
var trees = {
  _tr_init: _tr_init_1,
  _tr_stored_block: _tr_stored_block_1,
  _tr_flush_block: _tr_flush_block_1,
  _tr_tally: _tr_tally_1,
  _tr_align: _tr_align_1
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
var adler32_1 = adler32;
var makeTable = () => {
  let c, table = [];
  for (var n = 0; n < 256; n++) {
    c = n;
    for (var k = 0; k < 8; k++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[n] = c;
  }
  return table;
};
var crcTable = new Uint32Array(makeTable());
var crc32 = (crc, buf, len, pos) => {
  const t = crcTable;
  const end = pos + len;
  crc ^= -1;
  for (let i = pos; i < end; i++) {
    crc = crc >>> 8 ^ t[(crc ^ buf[i]) & 255];
  }
  return crc ^ -1;
};
var crc32_1 = crc32;
var messages = {
  2: "need dictionary",
  /* Z_NEED_DICT       2  */
  1: "stream end",
  /* Z_STREAM_END      1  */
  0: "",
  /* Z_OK              0  */
  "-1": "file error",
  /* Z_ERRNO         (-1) */
  "-2": "stream error",
  /* Z_STREAM_ERROR  (-2) */
  "-3": "data error",
  /* Z_DATA_ERROR    (-3) */
  "-4": "insufficient memory",
  /* Z_MEM_ERROR     (-4) */
  "-5": "buffer error",
  /* Z_BUF_ERROR     (-5) */
  "-6": "incompatible version"
  /* Z_VERSION_ERROR (-6) */
};
var constants$2 = {
  /* Allowed flush values; see deflate() and inflate() below for details */
  Z_NO_FLUSH: 0,
  Z_PARTIAL_FLUSH: 1,
  Z_SYNC_FLUSH: 2,
  Z_FULL_FLUSH: 3,
  Z_FINISH: 4,
  Z_BLOCK: 5,
  Z_TREES: 6,
  /* Return codes for the compression/decompression functions. Negative values
  * are errors, positive values are used for special but normal events.
  */
  Z_OK: 0,
  Z_STREAM_END: 1,
  Z_NEED_DICT: 2,
  Z_ERRNO: -1,
  Z_STREAM_ERROR: -2,
  Z_DATA_ERROR: -3,
  Z_MEM_ERROR: -4,
  Z_BUF_ERROR: -5,
  //Z_VERSION_ERROR: -6,
  /* compression levels */
  Z_NO_COMPRESSION: 0,
  Z_BEST_SPEED: 1,
  Z_BEST_COMPRESSION: 9,
  Z_DEFAULT_COMPRESSION: -1,
  Z_FILTERED: 1,
  Z_HUFFMAN_ONLY: 2,
  Z_RLE: 3,
  Z_FIXED: 4,
  Z_DEFAULT_STRATEGY: 0,
  /* Possible values of the data_type field (though see inflate()) */
  Z_BINARY: 0,
  Z_TEXT: 1,
  //Z_ASCII:                1, // = Z_TEXT (deprecated)
  Z_UNKNOWN: 2,
  /* The deflate compression method */
  Z_DEFLATED: 8
  //Z_NULL:                 null // Use -1 or null inline, depending on var type
};
var { _tr_init, _tr_stored_block, _tr_flush_block, _tr_tally, _tr_align } = trees;
var {
  Z_NO_FLUSH: Z_NO_FLUSH$2,
  Z_PARTIAL_FLUSH,
  Z_FULL_FLUSH: Z_FULL_FLUSH$1,
  Z_FINISH: Z_FINISH$3,
  Z_BLOCK: Z_BLOCK$1,
  Z_OK: Z_OK$3,
  Z_STREAM_END: Z_STREAM_END$3,
  Z_STREAM_ERROR: Z_STREAM_ERROR$2,
  Z_DATA_ERROR: Z_DATA_ERROR$2,
  Z_BUF_ERROR: Z_BUF_ERROR$2,
  Z_DEFAULT_COMPRESSION: Z_DEFAULT_COMPRESSION$1,
  Z_FILTERED,
  Z_HUFFMAN_ONLY,
  Z_RLE,
  Z_FIXED,
  Z_DEFAULT_STRATEGY: Z_DEFAULT_STRATEGY$1,
  Z_UNKNOWN,
  Z_DEFLATED: Z_DEFLATED$2
} = constants$2;
var MAX_MEM_LEVEL = 9;
var MAX_WBITS$1 = 15;
var DEF_MEM_LEVEL = 8;
var LENGTH_CODES = 29;
var LITERALS = 256;
var L_CODES = LITERALS + 1 + LENGTH_CODES;
var D_CODES = 30;
var BL_CODES = 19;
var HEAP_SIZE = 2 * L_CODES + 1;
var MAX_BITS = 15;
var MIN_MATCH = 3;
var MAX_MATCH = 258;
var MIN_LOOKAHEAD = MAX_MATCH + MIN_MATCH + 1;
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
  strm.msg = messages[errorCode];
  return errorCode;
};
var rank = (f) => {
  return f * 2 - (f > 4 ? 9 : 0);
};
var zero = (buf) => {
  let len = buf.length;
  while (--len >= 0) {
    buf[len] = 0;
  }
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
  if (s.legacy_hash) {
    h = s.ins_h = HASH(s, s.ins_h, s.window[str + MIN_MATCH - 1]);
  } else {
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
  if (len > strm.avail_out) {
    len = strm.avail_out;
  }
  if (len === 0) {
    return;
  }
  strm.output.set(s.pending_buf.subarray(s.pending_out, s.pending_out + len), strm.next_out);
  strm.next_out += len;
  s.pending_out += len;
  strm.total_out += len;
  strm.avail_out -= len;
  s.pending -= len;
  if (s.pending === 0) {
    s.pending_out = 0;
  }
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
  if (len > size) {
    len = size;
  }
  if (len === 0) {
    return 0;
  }
  strm.avail_in -= len;
  buf.set(strm.input.subarray(strm.next_in, strm.next_in + len), start);
  if (strm.state.wrap === 1) {
    strm.adler = adler32_1(strm.adler, buf, len, start);
  } else if (strm.state.wrap === 2) {
    strm.adler = crc32_1(strm.adler, buf, len, start);
  }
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
  if (s.prev_length >= s.good_match) {
    chain_length >>= 2;
  }
  if (nice_match > s.lookahead) {
    nice_match = s.lookahead;
  }
  do {
    match2 = cur_match;
    if (_win[match2 + best_len] !== scan_end || _win[match2 + best_len - 1] !== scan_end1 || _win[match2] !== _win[scan] || _win[++match2] !== _win[scan + 1]) {
      continue;
    }
    scan += 2;
    match2++;
    do {
    } while (_win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && _win[++scan] === _win[++match2] && scan < strend);
    len = MAX_MATCH - (strend - scan);
    scan = strend - MAX_MATCH;
    if (len > best_len) {
      s.match_start = cur_match;
      best_len = len;
      if (len >= nice_match) {
        break;
      }
      scan_end1 = _win[scan + best_len - 1];
      scan_end = _win[scan + best_len];
    }
  } while ((cur_match = prev[cur_match & wmask]) > limit && --chain_length !== 0);
  if (best_len <= s.lookahead) {
    return best_len;
  }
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
      if (s.insert > s.strstart) {
        s.insert = s.strstart;
      }
      slide_hash(s);
      more += _w_size;
    }
    if (s.strm.avail_in === 0) {
      break;
    }
    n = read_buf(s.strm, s.window, s.strstart + s.lookahead, more);
    s.lookahead += n;
    if (!s.legacy_hash) {
      if (s.lookahead + s.insert > MIN_MATCH) {
        str = s.strstart - s.insert;
        while (s.insert) {
          INSERT_STRING(s, str);
          str++;
          s.insert--;
          if (s.lookahead + s.insert <= MIN_MATCH) {
            break;
          }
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
        if (s.lookahead + s.insert < MIN_MATCH) {
          break;
        }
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
    if (s.strm.avail_out < have) {
      break;
    }
    have = s.strm.avail_out - have;
    left = s.strstart - s.block_start;
    if (len > left + s.strm.avail_in) {
      len = left + s.strm.avail_in;
    }
    if (len > have) {
      len = have;
    }
    if (len < min_block && (len === 0 && flush !== Z_FINISH$3 || flush === Z_NO_FLUSH$2 || len !== left + s.strm.avail_in)) {
      break;
    }
    last = flush === Z_FINISH$3 && len === left + s.strm.avail_in ? 1 : 0;
    _tr_stored_block(s, 0, 0, last);
    s.pending_buf[s.pending - 4] = len;
    s.pending_buf[s.pending - 3] = len >> 8;
    s.pending_buf[s.pending - 2] = ~len;
    s.pending_buf[s.pending - 1] = ~len >> 8;
    flush_pending(s.strm);
    if (left) {
      if (left > len) {
        left = len;
      }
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
        if (s.matches < 2) {
          s.matches++;
        }
        if (s.insert > s.strstart) {
          s.insert = s.strstart;
        }
      }
      s.window.set(s.strm.input.subarray(s.strm.next_in - used, s.strm.next_in), s.strstart);
      s.strstart += used;
      s.insert += used > s.w_size - s.insert ? s.w_size - s.insert : used;
    }
    s.block_start = s.strstart;
  }
  if (s.high_water < s.strstart) {
    s.high_water = s.strstart;
  }
  if (last) {
    return BS_FINISH_DONE;
  }
  if (flush !== Z_NO_FLUSH$2 && flush !== Z_FINISH$3 && s.strm.avail_in === 0 && s.strstart === s.block_start) {
    return BS_BLOCK_DONE;
  }
  have = s.window_size - s.strstart;
  if (s.strm.avail_in > have && s.block_start >= s.w_size) {
    s.block_start -= s.w_size;
    s.strstart -= s.w_size;
    s.window.set(s.window.subarray(s.w_size, s.w_size + s.strstart), 0);
    if (s.matches < 2) {
      s.matches++;
    }
    have += s.w_size;
    if (s.insert > s.strstart) {
      s.insert = s.strstart;
    }
  }
  if (have > s.strm.avail_in) {
    have = s.strm.avail_in;
  }
  if (have) {
    read_buf(s.strm, s.window, s.strstart, have);
    s.strstart += have;
    s.insert += have > s.w_size - s.insert ? s.w_size - s.insert : have;
  }
  if (s.high_water < s.strstart) {
    s.high_water = s.strstart;
  }
  have = s.bi_valid + 42 >> 3;
  have = s.pending_buf_size - have > 65535 ? 65535 : s.pending_buf_size - have;
  min_block = have > s.w_size ? s.w_size : have;
  left = s.strstart - s.block_start;
  if (left >= min_block || (left || flush === Z_FINISH$3) && flush !== Z_NO_FLUSH$2 && s.strm.avail_in === 0 && left <= have) {
    len = left > have ? have : left;
    last = flush === Z_FINISH$3 && s.strm.avail_in === 0 && len === left ? 1 : 0;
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
      if (s.lookahead < MIN_LOOKAHEAD && flush === Z_NO_FLUSH$2) {
        return BS_NEED_MORE;
      }
      if (s.lookahead === 0) {
        break;
      }
    }
    hash_head = 0;
    if (s.lookahead >= MIN_MATCH) {
      hash_head = INSERT_STRING(s, s.strstart);
    }
    if (hash_head !== 0 && s.strstart - hash_head <= s.w_size - MIN_LOOKAHEAD) {
      s.match_length = longest_match(s, hash_head);
    }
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
      if (s.strm.avail_out === 0) {
        return BS_NEED_MORE;
      }
    }
  }
  s.insert = s.strstart < MIN_MATCH - 1 ? s.strstart : MIN_MATCH - 1;
  if (flush === Z_FINISH$3) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) {
      return BS_FINISH_STARTED;
    }
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) {
      return BS_NEED_MORE;
    }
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
      if (s.lookahead < MIN_LOOKAHEAD && flush === Z_NO_FLUSH$2) {
        return BS_NEED_MORE;
      }
      if (s.lookahead === 0) {
        break;
      }
    }
    hash_head = 0;
    if (s.lookahead >= MIN_MATCH) {
      hash_head = INSERT_STRING(s, s.strstart);
    }
    s.prev_length = s.match_length;
    s.prev_match = s.match_start;
    s.match_length = MIN_MATCH - 1;
    if (hash_head !== 0 && s.prev_length < s.max_lazy_match && s.strstart - hash_head <= s.w_size - MIN_LOOKAHEAD) {
      s.match_length = longest_match(s, hash_head);
      if (s.match_length <= 5 && (s.strategy === Z_FILTERED || s.match_length === MIN_MATCH && s.strstart - s.match_start > 4096)) {
        s.match_length = MIN_MATCH - 1;
      }
    }
    if (s.prev_length >= MIN_MATCH && s.match_length <= s.prev_length) {
      max_insert = s.strstart + s.lookahead - MIN_MATCH;
      bflush = _tr_tally(s, s.strstart - 1 - s.prev_match, s.prev_length - MIN_MATCH);
      s.lookahead -= s.prev_length - 1;
      s.prev_length -= 2;
      do {
        if (++s.strstart <= max_insert) {
          hash_head = INSERT_STRING(s, s.strstart);
        }
      } while (--s.prev_length !== 0);
      s.match_available = 0;
      s.match_length = MIN_MATCH - 1;
      s.strstart++;
      if (bflush) {
        flush_block_only(s, false);
        if (s.strm.avail_out === 0) {
          return BS_NEED_MORE;
        }
      }
    } else if (s.match_available) {
      bflush = _tr_tally(s, 0, s.window[s.strstart - 1]);
      if (bflush) {
        flush_block_only(s, false);
      }
      s.strstart++;
      s.lookahead--;
      if (s.strm.avail_out === 0) {
        return BS_NEED_MORE;
      }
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
  if (flush === Z_FINISH$3) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) {
      return BS_FINISH_STARTED;
    }
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) {
      return BS_NEED_MORE;
    }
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
      if (s.lookahead <= MAX_MATCH && flush === Z_NO_FLUSH$2) {
        return BS_NEED_MORE;
      }
      if (s.lookahead === 0) {
        break;
      }
    }
    s.match_length = 0;
    if (s.lookahead >= MIN_MATCH && s.strstart > 0) {
      scan = s.strstart - 1;
      prev = _win[scan];
      if (prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan]) {
        strend = s.strstart + MAX_MATCH;
        do {
        } while (prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && prev === _win[++scan] && scan < strend);
        s.match_length = MAX_MATCH - (strend - scan);
        if (s.match_length > s.lookahead) {
          s.match_length = s.lookahead;
        }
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
      if (s.strm.avail_out === 0) {
        return BS_NEED_MORE;
      }
    }
  }
  s.insert = 0;
  if (flush === Z_FINISH$3) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) {
      return BS_FINISH_STARTED;
    }
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) {
      return BS_NEED_MORE;
    }
  }
  return BS_BLOCK_DONE;
};
var deflate_huff = (s, flush) => {
  let bflush;
  for (; ; ) {
    if (s.lookahead === 0) {
      fill_window(s);
      if (s.lookahead === 0) {
        if (flush === Z_NO_FLUSH$2) {
          return BS_NEED_MORE;
        }
        break;
      }
    }
    s.match_length = 0;
    bflush = _tr_tally(s, 0, s.window[s.strstart]);
    s.lookahead--;
    s.strstart++;
    if (bflush) {
      flush_block_only(s, false);
      if (s.strm.avail_out === 0) {
        return BS_NEED_MORE;
      }
    }
  }
  s.insert = 0;
  if (flush === Z_FINISH$3) {
    flush_block_only(s, true);
    if (s.strm.avail_out === 0) {
      return BS_FINISH_STARTED;
    }
    return BS_FINISH_DONE;
  }
  if (s.sym_next) {
    flush_block_only(s, false);
    if (s.strm.avail_out === 0) {
      return BS_NEED_MORE;
    }
  }
  return BS_BLOCK_DONE;
};
function Config(good_length, max_lazy, nice_length, max_chain, func) {
  this.good_length = good_length;
  this.max_lazy = max_lazy;
  this.nice_length = nice_length;
  this.max_chain = max_chain;
  this.func = func;
}
var configuration_table = [
  /*      good lazy nice chain */
  new Config(0, 0, 0, 0, deflate_stored),
  /* 0 store only */
  new Config(4, 4, 8, 4, deflate_fast),
  /* 1 max speed, no lazy matches */
  new Config(4, 5, 16, 8, deflate_fast),
  /* 2 */
  new Config(4, 6, 32, 32, deflate_fast),
  /* 3 */
  new Config(4, 4, 16, 16, deflate_slow),
  /* 4 lazy matches */
  new Config(8, 16, 32, 32, deflate_slow),
  /* 5 */
  new Config(8, 16, 128, 128, deflate_slow),
  /* 6 */
  new Config(8, 32, 128, 256, deflate_slow),
  /* 7 */
  new Config(32, 128, 258, 1024, deflate_slow),
  /* 8 */
  new Config(32, 258, 258, 4096, deflate_slow)
  /* 9 max compression */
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
function DeflateState() {
  this.strm = null;
  this.status = 0;
  this.pending_buf = null;
  this.pending_buf_size = 0;
  this.pending_out = 0;
  this.pending = 0;
  this.wrap = 0;
  this.gzhead = null;
  this.gzindex = 0;
  this.method = Z_DEFLATED$2;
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
  this.dyn_dtree = new Uint16Array((2 * D_CODES + 1) * 2);
  this.bl_tree = new Uint16Array((2 * BL_CODES + 1) * 2);
  zero(this.dyn_ltree);
  zero(this.dyn_dtree);
  zero(this.bl_tree);
  this.l_desc = null;
  this.d_desc = null;
  this.bl_desc = null;
  this.bl_count = new Uint16Array(MAX_BITS + 1);
  this.heap = new Uint16Array(2 * L_CODES + 1);
  zero(this.heap);
  this.heap_len = 0;
  this.heap_max = 0;
  this.depth = new Uint16Array(2 * L_CODES + 1);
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
var deflateStateCheck = (strm) => {
  if (!strm) {
    return 1;
  }
  const s = strm.state;
  if (!s || s.strm !== strm || s.status !== INIT_STATE && //#ifdef GZIP
  s.status !== GZIP_STATE && //#endif
  s.status !== EXTRA_STATE && s.status !== NAME_STATE && s.status !== COMMENT_STATE && s.status !== HCRC_STATE && s.status !== BUSY_STATE && s.status !== FINISH_STATE) {
    return 1;
  }
  return 0;
};
var deflateResetKeep = (strm) => {
  if (deflateStateCheck(strm)) {
    return err(strm, Z_STREAM_ERROR$2);
  }
  strm.total_in = strm.total_out = 0;
  strm.data_type = Z_UNKNOWN;
  const s = strm.state;
  s.pending = 0;
  s.pending_out = 0;
  if (s.wrap < 0) {
    s.wrap = -s.wrap;
  }
  s.status = //#ifdef GZIP
  s.wrap === 2 ? GZIP_STATE : (
    //#endif
    s.wrap ? INIT_STATE : BUSY_STATE
  );
  strm.adler = s.wrap === 2 ? 0 : 1;
  s.last_flush = -2;
  _tr_init(s);
  return Z_OK$3;
};
var deflateReset = (strm) => {
  const ret = deflateResetKeep(strm);
  if (ret === Z_OK$3) {
    lm_init(strm.state);
  }
  return ret;
};
var deflateSetHeader = (strm, head) => {
  if (deflateStateCheck(strm) || strm.state.wrap !== 2) {
    return Z_STREAM_ERROR$2;
  }
  strm.state.gzhead = head;
  return Z_OK$3;
};
var deflateInit2 = (strm, level, method, windowBits, memLevel, strategy, legacyHash) => {
  if (!strm) {
    return Z_STREAM_ERROR$2;
  }
  let wrap = 1;
  if (level === Z_DEFAULT_COMPRESSION$1) {
    level = 6;
  }
  if (windowBits < 0) {
    wrap = 0;
    windowBits = -windowBits;
  } else if (windowBits > 15) {
    wrap = 2;
    windowBits -= 16;
  }
  if (memLevel < 1 || memLevel > MAX_MEM_LEVEL || method !== Z_DEFLATED$2 || windowBits < 8 || windowBits > 15 || level < 0 || level > 9 || strategy < 0 || strategy > Z_FIXED || windowBits === 8 && wrap !== 1) {
    return err(strm, Z_STREAM_ERROR$2);
  }
  if (windowBits === 8) {
    windowBits = 9;
  }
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
  if (!s.legacy_hash && s.hash_bits < 15) {
    s.hash_bits = 15;
  }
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
var deflateInit = (strm, level) => {
  return deflateInit2(strm, level, Z_DEFLATED$2, MAX_WBITS$1, DEF_MEM_LEVEL, Z_DEFAULT_STRATEGY$1);
};
var deflate$2 = (strm, flush) => {
  if (deflateStateCheck(strm) || flush > Z_BLOCK$1 || flush < 0) {
    return strm ? err(strm, Z_STREAM_ERROR$2) : Z_STREAM_ERROR$2;
  }
  const s = strm.state;
  if (!strm.output || strm.avail_in !== 0 && !strm.input || s.status === FINISH_STATE && flush !== Z_FINISH$3) {
    return err(strm, strm.avail_out === 0 ? Z_BUF_ERROR$2 : Z_STREAM_ERROR$2);
  }
  const old_flush = s.last_flush;
  s.last_flush = flush;
  if (s.pending !== 0) {
    flush_pending(strm);
    if (strm.avail_out === 0) {
      s.last_flush = -1;
      return Z_OK$3;
    }
  } else if (strm.avail_in === 0 && rank(flush) <= rank(old_flush) && flush !== Z_FINISH$3) {
    return err(strm, Z_BUF_ERROR$2);
  }
  if (s.status === FINISH_STATE && strm.avail_in !== 0) {
    return err(strm, Z_BUF_ERROR$2);
  }
  if (s.status === INIT_STATE && s.wrap === 0) {
    s.status = BUSY_STATE;
  }
  if (s.status === INIT_STATE) {
    let header = Z_DEFLATED$2 + (s.w_bits - 8 << 4) << 8;
    let level_flags = -1;
    if (s.strategy >= Z_HUFFMAN_ONLY || s.level < 2) {
      level_flags = 0;
    } else if (s.level < 6) {
      level_flags = 1;
    } else if (s.level === 6) {
      level_flags = 2;
    } else {
      level_flags = 3;
    }
    header |= level_flags << 6;
    if (s.strstart !== 0) {
      header |= PRESET_DICT;
    }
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
      return Z_OK$3;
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
      put_byte(s, s.level === 9 ? 2 : s.strategy >= Z_HUFFMAN_ONLY || s.level < 2 ? 4 : 0);
      put_byte(s, OS_CODE);
      s.status = BUSY_STATE;
      flush_pending(strm);
      if (s.pending !== 0) {
        s.last_flush = -1;
        return Z_OK$3;
      }
    } else {
      put_byte(
        s,
        (s.gzhead.text ? 1 : 0) + (s.gzhead.hcrc ? 2 : 0) + (!s.gzhead.extra ? 0 : 4) + (!s.gzhead.name ? 0 : 8) + (!s.gzhead.comment ? 0 : 16)
      );
      put_byte(s, s.gzhead.time & 255);
      put_byte(s, s.gzhead.time >> 8 & 255);
      put_byte(s, s.gzhead.time >> 16 & 255);
      put_byte(s, s.gzhead.time >> 24 & 255);
      put_byte(s, s.level === 9 ? 2 : s.strategy >= Z_HUFFMAN_ONLY || s.level < 2 ? 4 : 0);
      put_byte(s, s.gzhead.os & 255);
      if (s.gzhead.extra && s.gzhead.extra.length) {
        put_byte(s, s.gzhead.extra.length & 255);
        put_byte(s, s.gzhead.extra.length >> 8 & 255);
      }
      if (s.gzhead.hcrc) {
        strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending, 0);
      }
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
        if (s.gzhead.hcrc && s.pending > beg) {
          strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
        }
        s.gzindex += copy;
        flush_pending(strm);
        if (s.pending !== 0) {
          s.last_flush = -1;
          return Z_OK$3;
        }
        beg = 0;
        left -= copy;
      }
      let gzhead_extra = new Uint8Array(s.gzhead.extra);
      s.pending_buf.set(gzhead_extra.subarray(s.gzindex, s.gzindex + left), s.pending);
      s.pending += left;
      if (s.gzhead.hcrc && s.pending > beg) {
        strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
      }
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
          if (s.gzhead.hcrc && s.pending > beg) {
            strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
          }
          flush_pending(strm);
          if (s.pending !== 0) {
            s.last_flush = -1;
            return Z_OK$3;
          }
          beg = 0;
        }
        if (s.gzindex < s.gzhead.name.length) {
          val = s.gzhead.name.charCodeAt(s.gzindex++) & 255;
        } else {
          val = 0;
        }
        put_byte(s, val);
      } while (val !== 0);
      if (s.gzhead.hcrc && s.pending > beg) {
        strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
      }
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
          if (s.gzhead.hcrc && s.pending > beg) {
            strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
          }
          flush_pending(strm);
          if (s.pending !== 0) {
            s.last_flush = -1;
            return Z_OK$3;
          }
          beg = 0;
        }
        if (s.gzindex < s.gzhead.comment.length) {
          val = s.gzhead.comment.charCodeAt(s.gzindex++) & 255;
        } else {
          val = 0;
        }
        put_byte(s, val);
      } while (val !== 0);
      if (s.gzhead.hcrc && s.pending > beg) {
        strm.adler = crc32_1(strm.adler, s.pending_buf, s.pending - beg, beg);
      }
    }
    s.status = HCRC_STATE;
  }
  if (s.status === HCRC_STATE) {
    if (s.gzhead.hcrc) {
      if (s.pending + 2 > s.pending_buf_size) {
        flush_pending(strm);
        if (s.pending !== 0) {
          s.last_flush = -1;
          return Z_OK$3;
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
      return Z_OK$3;
    }
  }
  if (strm.avail_in !== 0 || s.lookahead !== 0 || flush !== Z_NO_FLUSH$2 && s.status !== FINISH_STATE) {
    let bstate = s.level === 0 ? deflate_stored(s, flush) : s.strategy === Z_HUFFMAN_ONLY ? deflate_huff(s, flush) : s.strategy === Z_RLE ? deflate_rle(s, flush) : configuration_table[s.level].func(s, flush);
    if (bstate === BS_FINISH_STARTED || bstate === BS_FINISH_DONE) {
      s.status = FINISH_STATE;
    }
    if (bstate === BS_NEED_MORE || bstate === BS_FINISH_STARTED) {
      if (strm.avail_out === 0) {
        s.last_flush = -1;
      }
      return Z_OK$3;
    }
    if (bstate === BS_BLOCK_DONE) {
      if (flush === Z_PARTIAL_FLUSH) {
        _tr_align(s);
      } else if (flush !== Z_BLOCK$1) {
        _tr_stored_block(s, 0, 0, false);
        if (flush === Z_FULL_FLUSH$1) {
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
        return Z_OK$3;
      }
    }
  }
  if (flush !== Z_FINISH$3) {
    return Z_OK$3;
  }
  if (s.wrap <= 0) {
    return Z_STREAM_END$3;
  }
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
  if (s.wrap > 0) {
    s.wrap = -s.wrap;
  }
  return s.pending !== 0 ? Z_OK$3 : Z_STREAM_END$3;
};
var deflateEnd = (strm) => {
  if (deflateStateCheck(strm)) {
    return Z_STREAM_ERROR$2;
  }
  const status = strm.state.status;
  strm.state = null;
  return status === BUSY_STATE ? err(strm, Z_DATA_ERROR$2) : Z_OK$3;
};
var deflateSetDictionary = (strm, dictionary) => {
  let dictLength = dictionary.length;
  if (deflateStateCheck(strm)) {
    return Z_STREAM_ERROR$2;
  }
  const s = strm.state;
  const wrap = s.wrap;
  if (wrap === 2 || wrap === 1 && s.status !== INIT_STATE || s.lookahead) {
    return Z_STREAM_ERROR$2;
  }
  if (wrap === 1) {
    strm.adler = adler32_1(strm.adler, dictionary, dictLength, 0);
  }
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
  return Z_OK$3;
};
var deflateInit_1 = deflateInit;
var deflateInit2_1 = deflateInit2;
var deflateReset_1 = deflateReset;
var deflateResetKeep_1 = deflateResetKeep;
var deflateSetHeader_1 = deflateSetHeader;
var deflate_2$1 = deflate$2;
var deflateEnd_1 = deflateEnd;
var deflateSetDictionary_1 = deflateSetDictionary;
var deflateInfo = "pako deflate (from Nodeca project)";
var deflate_1$2 = {
  deflateInit: deflateInit_1,
  deflateInit2: deflateInit2_1,
  deflateReset: deflateReset_1,
  deflateResetKeep: deflateResetKeep_1,
  deflateSetHeader: deflateSetHeader_1,
  deflate: deflate_2$1,
  deflateEnd: deflateEnd_1,
  deflateSetDictionary: deflateSetDictionary_1,
  deflateInfo
};
var _has = (obj, key) => {
  return Object.prototype.hasOwnProperty.call(obj, key);
};
var assign = function(obj) {
  const sources = Array.prototype.slice.call(arguments, 1);
  while (sources.length) {
    const source = sources.shift();
    if (!source) {
      continue;
    }
    if (typeof source !== "object") {
      throw new TypeError(source + "must be non-object");
    }
    for (const p in source) {
      if (_has(source, p)) {
        obj[p] = source[p];
      }
    }
  }
  return obj;
};
var flattenChunks = (chunks) => {
  let len = 0;
  for (let i = 0, l = chunks.length; i < l; i++) {
    len += chunks[i].length;
  }
  const result = new Uint8Array(len);
  for (let i = 0, pos = 0, l = chunks.length; i < l; i++) {
    let chunk = chunks[i];
    result.set(chunk, pos);
    pos += chunk.length;
  }
  return result;
};
var common = {
  assign,
  flattenChunks
};
var STR_APPLY_UIA_OK = true;
try {
  String.fromCharCode.apply(null, new Uint8Array(1));
} catch (__) {
  STR_APPLY_UIA_OK = false;
}
var _utf8len = new Uint8Array(256);
for (let q = 0; q < 256; q++) {
  _utf8len[q] = q >= 252 ? 6 : q >= 248 ? 5 : q >= 240 ? 4 : q >= 224 ? 3 : q >= 192 ? 2 : 1;
}
_utf8len[254] = _utf8len[255] = 1;
var string2buf = (str) => {
  if (typeof TextEncoder === "function" && TextEncoder.prototype.encode) {
    return new TextEncoder().encode(str);
  }
  let buf, c, c2, m_pos, i, str_len = str.length, buf_len = 0;
  for (m_pos = 0; m_pos < str_len; m_pos++) {
    c = str.charCodeAt(m_pos);
    if ((c & 64512) === 55296 && m_pos + 1 < str_len) {
      c2 = str.charCodeAt(m_pos + 1);
      if ((c2 & 64512) === 56320) {
        c = 65536 + (c - 55296 << 10) + (c2 - 56320);
        m_pos++;
      }
    }
    buf_len += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
  }
  buf = new Uint8Array(buf_len);
  for (i = 0, m_pos = 0; i < buf_len; m_pos++) {
    c = str.charCodeAt(m_pos);
    if ((c & 64512) === 55296 && m_pos + 1 < str_len) {
      c2 = str.charCodeAt(m_pos + 1);
      if ((c2 & 64512) === 56320) {
        c = 65536 + (c - 55296 << 10) + (c2 - 56320);
        m_pos++;
      }
    }
    if (c < 128) {
      buf[i++] = c;
    } else if (c < 2048) {
      buf[i++] = 192 | c >>> 6;
      buf[i++] = 128 | c & 63;
    } else if (c < 65536) {
      buf[i++] = 224 | c >>> 12;
      buf[i++] = 128 | c >>> 6 & 63;
      buf[i++] = 128 | c & 63;
    } else {
      buf[i++] = 240 | c >>> 18;
      buf[i++] = 128 | c >>> 12 & 63;
      buf[i++] = 128 | c >>> 6 & 63;
      buf[i++] = 128 | c & 63;
    }
  }
  return buf;
};
var buf2binstring = (buf, len) => {
  if (len < 65534) {
    if (buf.subarray && STR_APPLY_UIA_OK) {
      return String.fromCharCode.apply(null, buf.length === len ? buf : buf.subarray(0, len));
    }
  }
  let result = "";
  for (let i = 0; i < len; i++) {
    result += String.fromCharCode(buf[i]);
  }
  return result;
};
var buf2string = (buf, max) => {
  const len = max || buf.length;
  if (typeof TextDecoder === "function" && TextDecoder.prototype.decode) {
    return new TextDecoder().decode(buf.subarray(0, max));
  }
  let i, out;
  const utf16buf = new Array(len * 2);
  for (out = 0, i = 0; i < len; ) {
    let c = buf[i++];
    if (c < 128) {
      utf16buf[out++] = c;
      continue;
    }
    let c_len = _utf8len[c];
    if (c_len > 4) {
      utf16buf[out++] = 65533;
      i += c_len - 1;
      continue;
    }
    c &= c_len === 2 ? 31 : c_len === 3 ? 15 : 7;
    while (c_len > 1 && i < len) {
      c = c << 6 | buf[i++] & 63;
      c_len--;
    }
    if (c_len > 1) {
      utf16buf[out++] = 65533;
      continue;
    }
    if (c < 65536) {
      utf16buf[out++] = c;
    } else {
      c -= 65536;
      utf16buf[out++] = 55296 | c >> 10 & 1023;
      utf16buf[out++] = 56320 | c & 1023;
    }
  }
  return buf2binstring(utf16buf, out);
};
var utf8border = (buf, max) => {
  max = max || buf.length;
  if (max > buf.length) {
    max = buf.length;
  }
  let pos = max - 1;
  while (pos >= 0 && (buf[pos] & 192) === 128) {
    pos--;
  }
  if (pos < 0) {
    return max;
  }
  if (pos === 0) {
    return max;
  }
  return pos + _utf8len[buf[pos]] > max ? pos : max;
};
var strings = {
  string2buf,
  buf2string,
  utf8border
};
function ZStream() {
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
var zstream = ZStream;
var toString$1 = Object.prototype.toString;
var {
  Z_NO_FLUSH: Z_NO_FLUSH$1,
  Z_SYNC_FLUSH,
  Z_FULL_FLUSH,
  Z_FINISH: Z_FINISH$2,
  Z_OK: Z_OK$2,
  Z_STREAM_END: Z_STREAM_END$2,
  Z_DEFAULT_COMPRESSION,
  Z_DEFAULT_STRATEGY,
  Z_DEFLATED: Z_DEFLATED$1
} = constants$2;
var defaultOptions$1 = {
  level: Z_DEFAULT_COMPRESSION,
  method: Z_DEFLATED$1,
  chunkSize: 16384,
  windowBits: 15,
  memLevel: 8,
  strategy: Z_DEFAULT_STRATEGY,
  legacyHash: true
};
function Deflate$1(options) {
  this.options = common.assign({}, defaultOptions$1, options || {});
  let opt = this.options;
  if (opt.raw && opt.windowBits > 0) {
    opt.windowBits = -opt.windowBits;
  } else if (opt.gzip && opt.windowBits > 0 && opt.windowBits < 16) {
    opt.windowBits += 16;
  }
  this.err = 0;
  this.msg = "";
  this.ended = false;
  this.chunks = [];
  this.strm = new zstream();
  this.strm.avail_out = 0;
  let status = deflate_1$2.deflateInit2(
    this.strm,
    opt.level,
    opt.method,
    opt.windowBits,
    opt.memLevel,
    opt.strategy,
    opt.legacyHash
  );
  if (status !== Z_OK$2) {
    throw new Error(messages[status]);
  }
  if (opt.header) {
    deflate_1$2.deflateSetHeader(this.strm, opt.header);
  }
  if (opt.dictionary) {
    let dict;
    if (typeof opt.dictionary === "string") {
      dict = strings.string2buf(opt.dictionary);
    } else if (toString$1.call(opt.dictionary) === "[object ArrayBuffer]") {
      dict = new Uint8Array(opt.dictionary);
    } else {
      dict = opt.dictionary;
    }
    status = deflate_1$2.deflateSetDictionary(this.strm, dict);
    if (status !== Z_OK$2) {
      throw new Error(messages[status]);
    }
    this._dict_set = true;
  }
}
Deflate$1.prototype.push = function(data, flush_mode) {
  const strm = this.strm;
  const chunkSize = this.options.chunkSize;
  let status, _flush_mode;
  if (this.ended) {
    return false;
  }
  if (flush_mode === ~~flush_mode) _flush_mode = flush_mode;
  else _flush_mode = flush_mode === true ? Z_FINISH$2 : Z_NO_FLUSH$1;
  if (typeof data === "string") {
    strm.input = strings.string2buf(data);
  } else if (toString$1.call(data) === "[object ArrayBuffer]") {
    strm.input = new Uint8Array(data);
  } else {
    strm.input = data;
  }
  strm.next_in = 0;
  strm.avail_in = strm.input.length;
  for (; ; ) {
    if (strm.avail_out === 0) {
      strm.output = new Uint8Array(chunkSize);
      strm.next_out = 0;
      strm.avail_out = chunkSize;
    }
    if ((_flush_mode === Z_SYNC_FLUSH || _flush_mode === Z_FULL_FLUSH) && strm.avail_out <= 6) {
      this.onData(strm.output.subarray(0, strm.next_out));
      strm.avail_out = 0;
      continue;
    }
    status = deflate_1$2.deflate(strm, _flush_mode);
    if (status === Z_STREAM_END$2) {
      if (strm.next_out > 0) {
        this.onData(strm.output.subarray(0, strm.next_out));
      }
      status = deflate_1$2.deflateEnd(this.strm);
      this.onEnd(status);
      this.ended = true;
      return status === Z_OK$2;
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
    if (strm.avail_in === 0) break;
  }
  return true;
};
Deflate$1.prototype.onData = function(chunk) {
  this.chunks.push(chunk);
};
Deflate$1.prototype.onEnd = function(status) {
  if (status === Z_OK$2) {
    this.result = common.flattenChunks(this.chunks);
  }
  this.chunks = [];
  this.err = status;
  this.msg = this.strm.msg;
};
function deflate$1(input, options) {
  const deflator = new Deflate$1(options);
  deflator.push(input, true);
  if (deflator.err) {
    throw deflator.msg || messages[deflator.err];
  }
  return deflator.result;
}
function deflateRaw$1(input, options) {
  options = options || {};
  options.raw = true;
  return deflate$1(input, options);
}
function gzip$1(input, options) {
  options = options || {};
  options.gzip = true;
  return deflate$1(input, options);
}
var Deflate_1$1 = Deflate$1;
var deflate_2 = deflate$1;
var deflateRaw_1$1 = deflateRaw$1;
var gzip_1$1 = gzip$1;
var constants$1 = constants$2;
var deflate_1$1 = {
  Deflate: Deflate_1$1,
  deflate: deflate_2,
  deflateRaw: deflateRaw_1$1,
  gzip: gzip_1$1,
  constants: constants$1
};
var BAD$1 = 16209;
var TYPE$1 = 16191;
var inffast = function inflate_fast(strm, start) {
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
  top:
    do {
      if (bits < 15) {
        hold += input[_in++] << bits;
        bits += 8;
        hold += input[_in++] << bits;
        bits += 8;
      }
      here = lcode[hold & lmask];
      dolen:
        for (; ; ) {
          op = here >>> 24;
          hold >>>= op;
          bits -= op;
          op = here >>> 16 & 255;
          if (op === 0) {
            output[_out++] = here & 65535;
          } else if (op & 16) {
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
            dodist:
              for (; ; ) {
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
                        do {
                          output[_out++] = s_window[from++];
                        } while (--op);
                        from = _out - dist;
                        from_source = output;
                      }
                    } else if (wnext < op) {
                      from += wsize + wnext - op;
                      op -= wnext;
                      if (op < len) {
                        len -= op;
                        do {
                          output[_out++] = s_window[from++];
                        } while (--op);
                        from = 0;
                        if (wnext < len) {
                          op = wnext;
                          len -= op;
                          do {
                            output[_out++] = s_window[from++];
                          } while (--op);
                          from = _out - dist;
                          from_source = output;
                        }
                      }
                    } else {
                      from += wnext - op;
                      if (op < len) {
                        len -= op;
                        do {
                          output[_out++] = s_window[from++];
                        } while (--op);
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
                      if (len > 1) {
                        output[_out++] = from_source[from++];
                      }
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
                      if (len > 1) {
                        output[_out++] = output[from++];
                      }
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
  return;
};
var MAXBITS = 15;
var ENOUGH_LENS$1 = 852;
var ENOUGH_DISTS$1 = 592;
var CODES$1 = 0;
var LENS$1 = 1;
var DISTS$1 = 2;
var lbase = new Uint16Array([
  /* Length codes 257..285 base */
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
  /* Length codes 257..285 extra */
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
  /* Distance codes 0..29 base */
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
  /* Distance codes 0..29 extra */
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
  const count = new Uint16Array(MAXBITS + 1);
  const offs = new Uint16Array(MAXBITS + 1);
  let extra = null;
  let here_bits, here_op, here_val;
  for (len = 0; len <= MAXBITS; len++) {
    count[len] = 0;
  }
  for (sym = 0; sym < codes; sym++) {
    count[lens[lens_index + sym]]++;
  }
  root = bits;
  for (max = MAXBITS; max >= 1; max--) {
    if (count[max] !== 0) {
      break;
    }
  }
  if (root > max) {
    root = max;
  }
  if (max === 0) {
    table[table_index++] = 1 << 24 | 64 << 16 | 0;
    table[table_index++] = 1 << 24 | 64 << 16 | 0;
    opts.bits = 1;
    return 0;
  }
  for (min = 1; min < max; min++) {
    if (count[min] !== 0) {
      break;
    }
  }
  if (root < min) {
    root = min;
  }
  left = 1;
  for (len = 1; len <= MAXBITS; len++) {
    left <<= 1;
    left -= count[len];
    if (left < 0) {
      return -1;
    }
  }
  if (left > 0 && (type === CODES$1 || max !== 1)) {
    return -1;
  }
  offs[1] = 0;
  for (len = 1; len < MAXBITS; len++) {
    offs[len + 1] = offs[len] + count[len];
  }
  for (sym = 0; sym < codes; sym++) {
    if (lens[lens_index + sym] !== 0) {
      work[offs[lens[lens_index + sym]]++] = sym;
    }
  }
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
  if (type === LENS$1 && used > ENOUGH_LENS$1 || type === DISTS$1 && used > ENOUGH_DISTS$1) {
    return 1;
  }
  for (; ; ) {
    here_bits = len - drop;
    if (work[sym] + 1 < match2) {
      here_op = 0;
      here_val = work[sym];
    } else if (work[sym] >= match2) {
      here_op = extra[work[sym] - match2];
      here_val = base[work[sym] - match2];
    } else {
      here_op = 32 + 64;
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
    while (huff & incr) {
      incr >>= 1;
    }
    if (incr !== 0) {
      huff &= incr - 1;
      huff += incr;
    } else {
      huff = 0;
    }
    sym++;
    if (--count[len] === 0) {
      if (len === max) {
        break;
      }
      len = lens[lens_index + work[sym]];
    }
    if (len > root && (huff & mask) !== low) {
      if (drop === 0) {
        drop = root;
      }
      next += min;
      curr = len - drop;
      left = 1 << curr;
      while (curr + drop < max) {
        left -= count[curr + drop];
        if (left <= 0) {
          break;
        }
        curr++;
        left <<= 1;
      }
      used += 1 << curr;
      if (type === LENS$1 && used > ENOUGH_LENS$1 || type === DISTS$1 && used > ENOUGH_DISTS$1) {
        return 1;
      }
      low = huff & mask;
      table[low] = root << 24 | curr << 16 | next - table_index | 0;
    }
  }
  if (huff !== 0) {
    table[next + huff] = len - drop << 24 | 64 << 16 | 0;
  }
  opts.bits = root;
  return 0;
};
var inftrees = inflate_table;
var CODES = 0;
var LENS = 1;
var DISTS = 2;
var {
  Z_FINISH: Z_FINISH$1,
  Z_BLOCK,
  Z_TREES,
  Z_OK: Z_OK$1,
  Z_STREAM_END: Z_STREAM_END$1,
  Z_NEED_DICT: Z_NEED_DICT$1,
  Z_STREAM_ERROR: Z_STREAM_ERROR$1,
  Z_DATA_ERROR: Z_DATA_ERROR$1,
  Z_MEM_ERROR: Z_MEM_ERROR$1,
  Z_BUF_ERROR: Z_BUF_ERROR$1,
  Z_DEFLATED
} = constants$2;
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
var MAX_WBITS = 15;
var DEF_WBITS = MAX_WBITS;
var zswap32 = (q) => {
  return (q >>> 24 & 255) + (q >>> 8 & 65280) + ((q & 65280) << 8) + ((q & 255) << 24);
};
function InflateState() {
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
  this.lens = new Uint16Array(320);
  this.work = new Uint16Array(288);
  this.lendyn = null;
  this.distdyn = null;
  this.sane = 0;
  this.back = 0;
  this.was = 0;
}
var inflateStateCheck = (strm) => {
  if (!strm) {
    return 1;
  }
  const state = strm.state;
  if (!state || state.strm !== strm || state.mode < HEAD || state.mode > SYNC) {
    return 1;
  }
  return 0;
};
var inflateResetKeep = (strm) => {
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  const state = strm.state;
  strm.total_in = strm.total_out = state.total = 0;
  strm.msg = "";
  if (state.wrap) {
    strm.adler = state.wrap & 1;
  }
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
  return Z_OK$1;
};
var inflateReset = (strm) => {
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  const state = strm.state;
  state.wsize = 0;
  state.whave = 0;
  state.wnext = 0;
  return inflateResetKeep(strm);
};
var inflateReset2 = (strm, windowBits) => {
  let wrap;
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  const state = strm.state;
  if (windowBits < 0) {
    wrap = 0;
    windowBits = -windowBits;
  } else {
    wrap = (windowBits >> 4) + 5;
    if (windowBits < 48) {
      windowBits &= 15;
    }
  }
  if (windowBits && (windowBits < 8 || windowBits > 15)) {
    return Z_STREAM_ERROR$1;
  }
  if (state.window !== null && state.wbits !== windowBits) {
    state.window = null;
  }
  state.wrap = wrap;
  state.wbits = windowBits;
  return inflateReset(strm);
};
var inflateInit2 = (strm, windowBits) => {
  if (!strm) {
    return Z_STREAM_ERROR$1;
  }
  const state = new InflateState();
  strm.state = state;
  state.strm = strm;
  state.window = null;
  state.mode = HEAD;
  const ret = inflateReset2(strm, windowBits);
  if (ret !== Z_OK$1) {
    strm.state = null;
  }
  return ret;
};
var inflateInit = (strm) => {
  return inflateInit2(strm, DEF_WBITS);
};
var virgin = true;
var lenfix;
var distfix;
var fixedtables = (state) => {
  if (virgin) {
    lenfix = new Int32Array(512);
    distfix = new Int32Array(32);
    let sym = 0;
    while (sym < 144) {
      state.lens[sym++] = 8;
    }
    while (sym < 256) {
      state.lens[sym++] = 9;
    }
    while (sym < 280) {
      state.lens[sym++] = 7;
    }
    while (sym < 288) {
      state.lens[sym++] = 8;
    }
    inftrees(LENS, state.lens, 0, 288, lenfix, 0, state.work, { bits: 9 });
    sym = 0;
    while (sym < 32) {
      state.lens[sym++] = 5;
    }
    inftrees(DISTS, state.lens, 0, 32, distfix, 0, state.work, { bits: 5 });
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
  if (state.window === null) {
    state.window = new Uint8Array(1 << state.wbits);
  }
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
    if (dist > copy) {
      dist = copy;
    }
    state.window.set(src.subarray(end - copy, end - copy + dist), state.wnext);
    copy -= dist;
    if (copy) {
      state.window.set(src.subarray(end - copy, end), 0);
      state.wnext = copy;
      state.whave = state.wsize;
    } else {
      state.wnext += dist;
      if (state.wnext === state.wsize) {
        state.wnext = 0;
      }
      if (state.whave < state.wsize) {
        state.whave += dist;
      }
    }
  }
  return 0;
};
var inflate$2 = (strm, flush) => {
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
  const hbuf = new Uint8Array(4);
  let opts;
  let n;
  const order2 = (
    /* permutation of code lengths */
    new Uint8Array([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15])
  );
  if (inflateStateCheck(strm) || !strm.output || !strm.input && strm.avail_in !== 0) {
    return Z_STREAM_ERROR$1;
  }
  state = strm.state;
  if (state.mode === TYPE) {
    state.mode = TYPEDO;
  }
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
  ret = Z_OK$1;
  inf_leave:
    for (; ; ) {
      switch (state.mode) {
        case HEAD:
          if (state.wrap === 0) {
            state.mode = TYPEDO;
            break;
          }
          while (bits < 16) {
            if (have === 0) {
              break inf_leave;
            }
            have--;
            hold += input[next++] << bits;
            bits += 8;
          }
          if (state.wrap & 2 && hold === 35615) {
            if (state.wbits === 0) {
              state.wbits = 15;
            }
            state.check = 0;
            hbuf[0] = hold & 255;
            hbuf[1] = hold >>> 8 & 255;
            state.check = crc32_1(state.check, hbuf, 2, 0);
            hold = 0;
            bits = 0;
            state.mode = FLAGS;
            break;
          }
          if (state.head) {
            state.head.done = false;
          }
          if (!(state.wrap & 1) || /* check if zlib header allowed */
          (((hold & 255) << 8) + (hold >> 8)) % 31) {
            strm.msg = "incorrect header check";
            state.mode = BAD;
            break;
          }
          if ((hold & 15) !== Z_DEFLATED) {
            strm.msg = "unknown compression method";
            state.mode = BAD;
            break;
          }
          hold >>>= 4;
          bits -= 4;
          len = (hold & 15) + 8;
          if (state.wbits === 0) {
            state.wbits = len;
          }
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
            if (have === 0) {
              break inf_leave;
            }
            have--;
            hold += input[next++] << bits;
            bits += 8;
          }
          state.flags = hold;
          if ((state.flags & 255) !== Z_DEFLATED) {
            strm.msg = "unknown compression method";
            state.mode = BAD;
            break;
          }
          if (state.flags & 57344) {
            strm.msg = "unknown header flags set";
            state.mode = BAD;
            break;
          }
          if (state.head) {
            state.head.text = hold >> 8 & 1;
          }
          if (state.flags & 512 && state.wrap & 4) {
            hbuf[0] = hold & 255;
            hbuf[1] = hold >>> 8 & 255;
            state.check = crc32_1(state.check, hbuf, 2, 0);
          }
          hold = 0;
          bits = 0;
          state.mode = TIME;
        /* falls through */
        case TIME:
          while (bits < 32) {
            if (have === 0) {
              break inf_leave;
            }
            have--;
            hold += input[next++] << bits;
            bits += 8;
          }
          if (state.head) {
            state.head.time = hold;
          }
          if (state.flags & 512 && state.wrap & 4) {
            hbuf[0] = hold & 255;
            hbuf[1] = hold >>> 8 & 255;
            hbuf[2] = hold >>> 16 & 255;
            hbuf[3] = hold >>> 24 & 255;
            state.check = crc32_1(state.check, hbuf, 4, 0);
          }
          hold = 0;
          bits = 0;
          state.mode = OS;
        /* falls through */
        case OS:
          while (bits < 16) {
            if (have === 0) {
              break inf_leave;
            }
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
            state.check = crc32_1(state.check, hbuf, 2, 0);
          }
          hold = 0;
          bits = 0;
          state.mode = EXLEN;
        /* falls through */
        case EXLEN:
          if (state.flags & 1024) {
            while (bits < 16) {
              if (have === 0) {
                break inf_leave;
              }
              have--;
              hold += input[next++] << bits;
              bits += 8;
            }
            state.length = hold;
            if (state.head) {
              state.head.extra_len = hold;
            }
            if (state.flags & 512 && state.wrap & 4) {
              hbuf[0] = hold & 255;
              hbuf[1] = hold >>> 8 & 255;
              state.check = crc32_1(state.check, hbuf, 2, 0);
            }
            hold = 0;
            bits = 0;
          } else if (state.head) {
            state.head.extra = null;
          }
          state.mode = EXTRA;
        /* falls through */
        case EXTRA:
          if (state.flags & 1024) {
            copy = state.length;
            if (copy > have) {
              copy = have;
            }
            if (copy) {
              if (state.head) {
                len = state.head.extra_len - state.length;
                if (!state.head.extra) {
                  state.head.extra = new Uint8Array(state.head.extra_len);
                }
                state.head.extra.set(
                  input.subarray(
                    next,
                    // extra field is limited to 65536 bytes
                    // - no need for additional size check
                    next + copy
                  ),
                  /*len + copy > state.head.extra_max - len ? state.head.extra_max : copy,*/
                  len
                );
              }
              if (state.flags & 512 && state.wrap & 4) {
                state.check = crc32_1(state.check, input, copy, next);
              }
              have -= copy;
              next += copy;
              state.length -= copy;
            }
            if (state.length) {
              break inf_leave;
            }
          }
          state.length = 0;
          state.mode = NAME;
        /* falls through */
        case NAME:
          if (state.flags & 2048) {
            if (have === 0) {
              break inf_leave;
            }
            copy = 0;
            do {
              len = input[next + copy++];
              if (state.head && len && state.length < 65536) {
                state.head.name += String.fromCharCode(len);
              }
            } while (len && copy < have);
            if (state.flags & 512 && state.wrap & 4) {
              state.check = crc32_1(state.check, input, copy, next);
            }
            have -= copy;
            next += copy;
            if (len) {
              break inf_leave;
            }
          } else if (state.head) {
            state.head.name = null;
          }
          state.length = 0;
          state.mode = COMMENT;
        /* falls through */
        case COMMENT:
          if (state.flags & 4096) {
            if (have === 0) {
              break inf_leave;
            }
            copy = 0;
            do {
              len = input[next + copy++];
              if (state.head && len && state.length < 65536) {
                state.head.comment += String.fromCharCode(len);
              }
            } while (len && copy < have);
            if (state.flags & 512 && state.wrap & 4) {
              state.check = crc32_1(state.check, input, copy, next);
            }
            have -= copy;
            next += copy;
            if (len) {
              break inf_leave;
            }
          } else if (state.head) {
            state.head.comment = null;
          }
          state.mode = HCRC;
        /* falls through */
        case HCRC:
          if (state.flags & 512) {
            while (bits < 16) {
              if (have === 0) {
                break inf_leave;
              }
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
            if (have === 0) {
              break inf_leave;
            }
            have--;
            hold += input[next++] << bits;
            bits += 8;
          }
          strm.adler = state.check = zswap32(hold);
          hold = 0;
          bits = 0;
          state.mode = DICT;
        /* falls through */
        case DICT:
          if (state.havedict === 0) {
            strm.next_out = put;
            strm.avail_out = left;
            strm.next_in = next;
            strm.avail_in = have;
            state.hold = hold;
            state.bits = bits;
            return Z_NEED_DICT$1;
          }
          strm.adler = state.check = 1;
          state.mode = TYPE;
        /* falls through */
        case TYPE:
          if (flush === Z_BLOCK || flush === Z_TREES) {
            break inf_leave;
          }
        /* falls through */
        case TYPEDO:
          if (state.last) {
            hold >>>= bits & 7;
            bits -= bits & 7;
            state.mode = CHECK;
            break;
          }
          while (bits < 3) {
            if (have === 0) {
              break inf_leave;
            }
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
              if (flush === Z_TREES) {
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
            if (have === 0) {
              break inf_leave;
            }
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
          if (flush === Z_TREES) {
            break inf_leave;
          }
        /* falls through */
        case COPY_:
          state.mode = COPY;
        /* falls through */
        case COPY:
          copy = state.length;
          if (copy) {
            if (copy > have) {
              copy = have;
            }
            if (copy > left) {
              copy = left;
            }
            if (copy === 0) {
              break inf_leave;
            }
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
            if (have === 0) {
              break inf_leave;
            }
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
        /* falls through */
        case LENLENS:
          while (state.have < state.ncode) {
            while (bits < 3) {
              if (have === 0) {
                break inf_leave;
              }
              have--;
              hold += input[next++] << bits;
              bits += 8;
            }
            state.lens[order2[state.have++]] = hold & 7;
            hold >>>= 3;
            bits -= 3;
          }
          while (state.have < 19) {
            state.lens[order2[state.have++]] = 0;
          }
          state.lencode = state.lendyn;
          state.lenbits = 7;
          opts = { bits: state.lenbits };
          ret = inftrees(CODES, state.lens, 0, 19, state.lencode, 0, state.work, opts);
          state.lenbits = opts.bits;
          if (ret) {
            strm.msg = "invalid code lengths set";
            state.mode = BAD;
            break;
          }
          state.have = 0;
          state.mode = CODELENS;
        /* falls through */
        case CODELENS:
          while (state.have < state.nlen + state.ndist) {
            for (; ; ) {
              here = state.lencode[hold & (1 << state.lenbits) - 1];
              here_bits = here >>> 24;
              here_op = here >>> 16 & 255;
              here_val = here & 65535;
              if (here_bits <= bits) {
                break;
              }
              if (have === 0) {
                break inf_leave;
              }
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
                  if (have === 0) {
                    break inf_leave;
                  }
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
                  if (have === 0) {
                    break inf_leave;
                  }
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
                  if (have === 0) {
                    break inf_leave;
                  }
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
              while (copy--) {
                state.lens[state.have++] = len;
              }
            }
          }
          if (state.mode === BAD) {
            break;
          }
          if (state.lens[256] === 0) {
            strm.msg = "invalid code -- missing end-of-block";
            state.mode = BAD;
            break;
          }
          state.lenbits = 9;
          opts = { bits: state.lenbits };
          ret = inftrees(LENS, state.lens, 0, state.nlen, state.lencode, 0, state.work, opts);
          state.lenbits = opts.bits;
          if (ret) {
            strm.msg = "invalid literal/lengths set";
            state.mode = BAD;
            break;
          }
          state.distbits = 6;
          state.distcode = state.distdyn;
          opts = { bits: state.distbits };
          ret = inftrees(DISTS, state.lens, state.nlen, state.ndist, state.distcode, 0, state.work, opts);
          state.distbits = opts.bits;
          if (ret) {
            strm.msg = "invalid distances set";
            state.mode = BAD;
            break;
          }
          state.mode = LEN_;
          if (flush === Z_TREES) {
            break inf_leave;
          }
        /* falls through */
        case LEN_:
          state.mode = LEN;
        /* falls through */
        case LEN:
          if (have >= 6 && left >= 258) {
            strm.next_out = put;
            strm.avail_out = left;
            strm.next_in = next;
            strm.avail_in = have;
            state.hold = hold;
            state.bits = bits;
            inffast(strm, _out);
            put = strm.next_out;
            output = strm.output;
            left = strm.avail_out;
            next = strm.next_in;
            input = strm.input;
            have = strm.avail_in;
            hold = state.hold;
            bits = state.bits;
            if (state.mode === TYPE) {
              state.back = -1;
            }
            break;
          }
          state.back = 0;
          for (; ; ) {
            here = state.lencode[hold & (1 << state.lenbits) - 1];
            here_bits = here >>> 24;
            here_op = here >>> 16 & 255;
            here_val = here & 65535;
            if (here_bits <= bits) {
              break;
            }
            if (have === 0) {
              break inf_leave;
            }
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
              if (last_bits + here_bits <= bits) {
                break;
              }
              if (have === 0) {
                break inf_leave;
              }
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
        /* falls through */
        case LENEXT:
          if (state.extra) {
            n = state.extra;
            while (bits < n) {
              if (have === 0) {
                break inf_leave;
              }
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
        /* falls through */
        case DIST:
          for (; ; ) {
            here = state.distcode[hold & (1 << state.distbits) - 1];
            here_bits = here >>> 24;
            here_op = here >>> 16 & 255;
            here_val = here & 65535;
            if (here_bits <= bits) {
              break;
            }
            if (have === 0) {
              break inf_leave;
            }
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
              if (last_bits + here_bits <= bits) {
                break;
              }
              if (have === 0) {
                break inf_leave;
              }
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
        /* falls through */
        case DISTEXT:
          if (state.extra) {
            n = state.extra;
            while (bits < n) {
              if (have === 0) {
                break inf_leave;
              }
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
        /* falls through */
        case MATCH:
          if (left === 0) {
            break inf_leave;
          }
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
            } else {
              from = state.wnext - copy;
            }
            if (copy > state.length) {
              copy = state.length;
            }
            from_source = state.window;
          } else {
            from_source = output;
            from = put - state.offset;
            copy = state.length;
          }
          if (copy > left) {
            copy = left;
          }
          left -= copy;
          state.length -= copy;
          do {
            output[put++] = from_source[from++];
          } while (--copy);
          if (state.length === 0) {
            state.mode = LEN;
          }
          break;
        case LIT:
          if (left === 0) {
            break inf_leave;
          }
          output[put++] = state.length;
          left--;
          state.mode = LEN;
          break;
        case CHECK:
          if (state.wrap) {
            while (bits < 32) {
              if (have === 0) {
                break inf_leave;
              }
              have--;
              hold |= input[next++] << bits;
              bits += 8;
            }
            _out -= left;
            strm.total_out += _out;
            state.total += _out;
            if (state.wrap & 4 && _out) {
              strm.adler = state.check = /*UPDATE_CHECK(state.check, put - _out, _out);*/
              state.flags ? crc32_1(state.check, output, _out, put - _out) : adler32_1(state.check, output, _out, put - _out);
            }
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
        /* falls through */
        case LENGTH:
          if (state.wrap && state.flags) {
            while (bits < 32) {
              if (have === 0) {
                break inf_leave;
              }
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
        /* falls through */
        case DONE:
          ret = Z_STREAM_END$1;
          break inf_leave;
        case BAD:
          ret = Z_DATA_ERROR$1;
          break inf_leave;
        case MEM:
          return Z_MEM_ERROR$1;
        case SYNC:
        /* falls through */
        default:
          return Z_STREAM_ERROR$1;
      }
    }
  strm.next_out = put;
  strm.avail_out = left;
  strm.next_in = next;
  strm.avail_in = have;
  state.hold = hold;
  state.bits = bits;
  if (state.wsize || _out !== strm.avail_out && state.mode < BAD && (state.mode < CHECK || flush !== Z_FINISH$1)) {
    if (updatewindow(strm, strm.output, strm.next_out, _out - strm.avail_out)) ;
  }
  _in -= strm.avail_in;
  _out -= strm.avail_out;
  strm.total_in += _in;
  strm.total_out += _out;
  state.total += _out;
  if (state.wrap & 4 && _out) {
    strm.adler = state.check = /*UPDATE_CHECK(state.check, strm.next_out - _out, _out);*/
    state.flags ? crc32_1(state.check, output, _out, strm.next_out - _out) : adler32_1(state.check, output, _out, strm.next_out - _out);
  }
  strm.data_type = state.bits + (state.last ? 64 : 0) + (state.mode === TYPE ? 128 : 0) + (state.mode === LEN_ || state.mode === COPY_ ? 256 : 0);
  if ((_in === 0 && _out === 0 || flush === Z_FINISH$1) && ret === Z_OK$1) {
    ret = Z_BUF_ERROR$1;
  }
  return ret;
};
var inflateEnd = (strm) => {
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  let state = strm.state;
  if (state.window) {
    state.window = null;
  }
  strm.state = null;
  return Z_OK$1;
};
var inflateGetHeader = (strm, head) => {
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  const state = strm.state;
  if ((state.wrap & 2) === 0) {
    return Z_STREAM_ERROR$1;
  }
  state.head = head;
  head.done = false;
  return Z_OK$1;
};
var inflateSetDictionary = (strm, dictionary) => {
  const dictLength = dictionary.length;
  let state;
  let dictid;
  let ret;
  if (inflateStateCheck(strm)) {
    return Z_STREAM_ERROR$1;
  }
  state = strm.state;
  if (state.wrap !== 0 && state.mode !== DICT) {
    return Z_STREAM_ERROR$1;
  }
  if (state.mode === DICT) {
    dictid = 1;
    dictid = adler32_1(dictid, dictionary, dictLength, 0);
    if (dictid !== state.check) {
      return Z_DATA_ERROR$1;
    }
  }
  ret = updatewindow(strm, dictionary, dictLength, dictLength);
  if (ret) {
    state.mode = MEM;
    return Z_MEM_ERROR$1;
  }
  state.havedict = 1;
  return Z_OK$1;
};
var inflateReset_1 = inflateReset;
var inflateReset2_1 = inflateReset2;
var inflateResetKeep_1 = inflateResetKeep;
var inflateInit_1 = inflateInit;
var inflateInit2_1 = inflateInit2;
var inflate_2$1 = inflate$2;
var inflateEnd_1 = inflateEnd;
var inflateGetHeader_1 = inflateGetHeader;
var inflateSetDictionary_1 = inflateSetDictionary;
var inflateInfo = "pako inflate (from Nodeca project)";
var inflate_1$2 = {
  inflateReset: inflateReset_1,
  inflateReset2: inflateReset2_1,
  inflateResetKeep: inflateResetKeep_1,
  inflateInit: inflateInit_1,
  inflateInit2: inflateInit2_1,
  inflate: inflate_2$1,
  inflateEnd: inflateEnd_1,
  inflateGetHeader: inflateGetHeader_1,
  inflateSetDictionary: inflateSetDictionary_1,
  inflateInfo
};
function GZheader() {
  this.text = 0;
  this.time = 0;
  this.xflags = 0;
  this.os = 0;
  this.extra = null;
  this.extra_len = 0;
  this.name = "";
  this.comment = "";
  this.hcrc = 0;
  this.done = false;
}
var gzheader = GZheader;
var toString = Object.prototype.toString;
var {
  Z_NO_FLUSH,
  Z_FINISH,
  Z_OK,
  Z_STREAM_END,
  Z_NEED_DICT,
  Z_STREAM_ERROR,
  Z_DATA_ERROR,
  Z_MEM_ERROR,
  Z_BUF_ERROR
} = constants$2;
var defaultOptions = {
  chunkSize: 1024 * 64,
  windowBits: 15,
  to: ""
};
function Inflate$1(options) {
  this.options = common.assign({}, defaultOptions, options || {});
  const opt = this.options;
  if (opt.raw && opt.windowBits >= 0 && opt.windowBits < 16) {
    opt.windowBits = -opt.windowBits;
    if (opt.windowBits === 0) {
      opt.windowBits = -15;
    }
  }
  if (opt.windowBits >= 0 && opt.windowBits < 16 && !(options && options.windowBits)) {
    opt.windowBits += 32;
  }
  if (opt.windowBits > 15 && opt.windowBits < 48) {
    if ((opt.windowBits & 15) === 0) {
      opt.windowBits |= 15;
    }
  }
  this.err = 0;
  this.msg = "";
  this.ended = false;
  this.chunks = [];
  this.strm = new zstream();
  this.strm.avail_out = 0;
  let status = inflate_1$2.inflateInit2(
    this.strm,
    opt.windowBits
  );
  if (status !== Z_OK) {
    throw new Error(messages[status]);
  }
  this.header = new gzheader();
  inflate_1$2.inflateGetHeader(this.strm, this.header);
  if (opt.dictionary) {
    if (typeof opt.dictionary === "string") {
      opt.dictionary = strings.string2buf(opt.dictionary);
    } else if (toString.call(opt.dictionary) === "[object ArrayBuffer]") {
      opt.dictionary = new Uint8Array(opt.dictionary);
    }
    if (opt.raw) {
      status = inflate_1$2.inflateSetDictionary(this.strm, opt.dictionary);
      if (status !== Z_OK) {
        throw new Error(messages[status]);
      }
    }
  }
}
Inflate$1.prototype.push = function(data, flush_mode) {
  const strm = this.strm;
  const chunkSize = this.options.chunkSize;
  const dictionary = this.options.dictionary;
  let status, _flush_mode, last_avail_out;
  if (this.ended) return false;
  if (flush_mode === ~~flush_mode) _flush_mode = flush_mode;
  else _flush_mode = flush_mode === true ? Z_FINISH : Z_NO_FLUSH;
  if (toString.call(data) === "[object ArrayBuffer]") {
    strm.input = new Uint8Array(data);
  } else {
    strm.input = data;
  }
  strm.next_in = 0;
  strm.avail_in = strm.input.length;
  for (; ; ) {
    if (strm.avail_out === 0) {
      strm.output = new Uint8Array(chunkSize);
      strm.next_out = 0;
      strm.avail_out = chunkSize;
    }
    status = inflate_1$2.inflate(strm, _flush_mode);
    if (status === Z_NEED_DICT && dictionary) {
      status = inflate_1$2.inflateSetDictionary(strm, dictionary);
      if (status === Z_OK) {
        status = inflate_1$2.inflate(strm, _flush_mode);
      } else if (status === Z_DATA_ERROR) {
        status = Z_NEED_DICT;
      }
    }
    while (strm.avail_in > 0 && status === Z_STREAM_END && strm.state.wrap & 2 && strm.state.flags !== 0 && strm.input[strm.next_in] !== 0) {
      inflate_1$2.inflateReset(strm);
      status = inflate_1$2.inflate(strm, _flush_mode);
    }
    switch (status) {
      case Z_STREAM_ERROR:
      case Z_DATA_ERROR:
      case Z_NEED_DICT:
      case Z_MEM_ERROR:
        this.onEnd(status);
        this.ended = true;
        return false;
    }
    last_avail_out = strm.avail_out;
    if (strm.next_out) {
      if (strm.avail_out === 0 || status === Z_STREAM_END || _flush_mode > 0) {
        if (this.options.to === "string") {
          let next_out_utf8 = strings.utf8border(strm.output, strm.next_out);
          let tail = strm.next_out - next_out_utf8;
          let utf8str = strings.buf2string(strm.output, next_out_utf8);
          strm.next_out = tail;
          strm.avail_out = chunkSize - tail;
          if (tail) strm.output.set(strm.output.subarray(next_out_utf8, next_out_utf8 + tail), 0);
          this.onData(utf8str);
        } else {
          this.onData(strm.output.length === strm.next_out ? strm.output : strm.output.subarray(0, strm.next_out));
          strm.avail_out = 0;
          strm.next_out = 0;
        }
      }
    }
    if ((status === Z_OK || status === Z_BUF_ERROR) && last_avail_out === 0) continue;
    if (status === Z_STREAM_END) {
      status = inflate_1$2.inflateEnd(this.strm);
      this.onEnd(status);
      this.ended = true;
      return true;
    }
    if (strm.avail_in === 0) {
      if (_flush_mode === Z_FINISH) {
        status = inflate_1$2.inflateEnd(this.strm);
        this.onEnd(status === Z_OK ? Z_BUF_ERROR : status);
        this.ended = true;
        return false;
      }
      break;
    }
  }
  return true;
};
Inflate$1.prototype.onData = function(chunk) {
  this.chunks.push(chunk);
};
Inflate$1.prototype.onEnd = function(status) {
  if (status === Z_OK) {
    if (this.options.to === "string") {
      this.result = this.chunks.join("");
    } else {
      this.result = common.flattenChunks(this.chunks);
    }
  }
  this.chunks = [];
  this.err = status;
  this.msg = this.strm.msg;
};
function inflate$1(input, options) {
  const inflator = new Inflate$1(options);
  inflator.push(input, true);
  if (inflator.err) throw inflator.msg || messages[inflator.err];
  return inflator.result;
}
function inflateRaw$1(input, options) {
  options = options || {};
  options.raw = true;
  return inflate$1(input, options);
}
var Inflate_1$1 = Inflate$1;
var inflate_2 = inflate$1;
var inflateRaw_1$1 = inflateRaw$1;
var ungzip$1 = inflate$1;
var constants = constants$2;
var inflate_1$1 = {
  Inflate: Inflate_1$1,
  inflate: inflate_2,
  inflateRaw: inflateRaw_1$1,
  ungzip: ungzip$1,
  constants
};
var { Deflate, deflate, deflateRaw, gzip } = deflate_1$1;
var { Inflate, inflate, inflateRaw, ungzip } = inflate_1$1;
var deflate_1 = deflate;
var Inflate_1 = Inflate;

// src/engine/packio.ts
var OBJ_OFS_DELTA = 6;
var OBJ_REF_DELTA = 7;
var INFLATE_CHUNK = 16384;
function inflateOne(buf, start) {
  const inf = new Inflate_1();
  for (let pos = start; pos < buf.length; ) {
    const end = Math.min(buf.length, pos + INFLATE_CHUNK);
    const slice = buf.subarray(pos, end);
    inf.push(slice);
    if (inf.ended) {
      if (inf.err >= 0) {
        const consumed = slice.length - (inf.strm?.avail_in ?? 0);
        return { data: new Uint8Array(inf.result), next: pos + consumed };
      }
      throw new Error(`zlib stream failed at byte ${pos}, pako err ${inf.err}`);
    }
    pos = end;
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
        const sha = await sha1Hex([new TextEncoder().encode(`${base.type} ${data.length}\0`), data]);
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
    chunks.push(deflate_1(obj.data, { level: 6 }));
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
async function objectClosure(store, roots, excludeRoots = []) {
  const excluded = /* @__PURE__ */ new Set();
  const excludeQueue = [...excludeRoots];
  while (excludeQueue.length) {
    const sha = excludeQueue.shift();
    if (excluded.has(sha)) continue;
    excluded.add(sha);
    const obj = await store.getObject(sha);
    if (!obj) continue;
    if (obj.type === "commit" || obj.type === "tag") {
      const refs = parseCommitRefs(obj.data);
      if (refs.tree) excludeQueue.push(refs.tree);
      excludeQueue.push(...refs.parents);
      if (refs.object) excludeQueue.push(refs.object);
    } else if (obj.type === "tree") {
      for (const e of parseTree(obj.data)) {
        if (e.mode === "160000") continue;
        excludeQueue.push(e.sha);
      }
    }
  }
  const out = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  const queue = [...roots];
  while (queue.length) {
    const sha = queue.shift();
    if (seen.has(sha) || excluded.has(sha)) continue;
    seen.add(sha);
    const obj = await store.getObject(sha);
    if (!obj) throw new Error(`missing object ${sha} referenced by history`);
    out.set(sha, obj);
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
  const commonHaves = [];
  for (const have of req.haves) {
    if (await store.hasObject(have)) commonHaves.push(have);
  }
  const lastCommon = commonHaves.length ? commonHaves[commonHaves.length - 1] : null;
  out.push(pkt(req.done && lastCommon ? `ACK ${lastCommon}
` : "NAK\n"));
  if (req.done) {
    const closure = await objectClosure(store, req.wants.map((w) => w.sha), commonHaves);
    out.push(await buildPack([...closure.values()]));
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
async function readBodyLimited(request, limit) {
  const cl = request.headers.get("Content-Length");
  if (cl !== null) {
    const n = Number(cl);
    if (Number.isFinite(n) && n > limit) return null;
  }
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}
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
      const buf = await readBodyLimited(request, MAX_BODY_BYTES);
      if (!buf) {
        return new Response("pack too large for this server", { status: 413 });
      }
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
app.post("/ui/repos", requireScope("admin"), createRepoForm);
app.get("/docs", (c) => {
  const wants = c.req.query("format") === "md" || (c.req.header("Accept") ?? "").includes("text/markdown");
  return wants ? docsText() : docsPage();
});
app.get("/llms.txt", () => docsText());
app.get("/:repo{[^/]+}", repoPage);
app.get("/assets/*", (c) => c.env.ASSETS.fetch(c.req.raw));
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
