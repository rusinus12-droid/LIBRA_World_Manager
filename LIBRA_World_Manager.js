//@name libra_world_manager
//@display-name LIBRA World Manager
//@author rusinus12-droid
//@api 3.0
//@version 4.1.0
//@update-url https://raw.githubusercontent.com/rusinus12-droid/LIBRA_World_Manager/main/LIBRA_World_Manager.js
//@allowed-ipc libra_story_author_core libra_entity_core libra_world_core libra_theme_studio
//@allowed-ipc libra_lore_reranker libra_ooc_assistant libra_output_guard libra_input_writer libra_persona_linker libra_chat_journal libra_voice_director

// Copyright (c) 2026 rusinus12-droid · LIBRA 라이선스 1.0
// 원작자의 명시적 허가 없는 리버스 엔지니어링 · 분석 · 개조 · 재배포를 금지합니다.
// 전문: https://github.com/rusinus12-droid/LIBRA_World_Manager/blob/main/LICENSE.txt

(async () => {
    /**
     * LIBRA World Manager — Long-Term Memory Core (v4)
     *
     * The core owns exactly four layers:
     *   1) Long-term memory      (LibraDbMemoryEngine: DB-Direct Sync, L0 turn packets, L1 episodes, continuity state)
     *   2) Extension layer       (ExtensionKernel v3: in-realm define + LibraLink IPC for independent RisuAI plugins)
     *   3) AI connection         (primary / auxiliary LLM profiles across 28+ providers)
     *   4) Embedding connection  (vector recall for long-term memory, shared with extensions)
     *
     * Every other layer (story authoring, entities, world state, readers, ...) lives in an
     * independent extension plugin that borrows the core's memory and AI connection through
     * the LibraLink SDK (see sdk/libra-link.js). Extensions are installed from the GitHub
     * registry through the "처음 시작하기" (Getting Started) screen.
     */
    const LIBRA_CORE_VERSION = '4.1.0';
    const LIBRA_CORE_PLUGIN_NAME = 'libra_world_manager';
    const PLUGIN_NAME = 'LIBRA World Manager';
    const LIBRA_REPO = Object.freeze({ owner: 'rusinus12-droid', name: 'LIBRA_World_Manager', branch: 'main' });
    const LIBRA_RAW_BASE = `https://raw.githubusercontent.com/${LIBRA_REPO.owner}/${LIBRA_REPO.name}/${LIBRA_REPO.branch}/`;
    const LIBRA_REPO_URL = `https://github.com/${LIBRA_REPO.owner}/${LIBRA_REPO.name}`;
    const LIBRA_REGISTRY_URL = `${LIBRA_RAW_BASE}registry.json`;
    const LIBRA_LINK_CHANNEL = 'libra-link';
    const LIBRA_LINK_PROTOCOL = 1;
    // Must mirror the //@allowed-ipc header lines: RisuAI only delivers IPC between
    // plugins that list each other by exact name (no wildcard support).
    const LIBRA_IPC_ALLOWED_PLUGINS = Object.freeze([
        'libra_story_author_core',
        'libra_entity_core',
        'libra_world_core',
        'libra_theme_studio',
        'libra_lore_reranker',
        'libra_ooc_assistant',
        'libra_output_guard',
        'libra_input_writer',
        'libra_persona_linker',
        'libra_chat_journal',
        'libra_voice_director'
    ]);

    try {
        globalThis.__LIBRA_CORE_RUNTIME__?.cleanup?.({ reason: 'reload' });
    } catch (_) {}

    let libraMainUnloaded = false;
    let beforeRequestReplacer = null;
    let afterRequestReplacer = null;
    const runtimeTimers = new Set();
    const trackTimeout = (fn, ms) => {
        const handle = setTimeout(() => {
            runtimeTimers.delete(handle);
            fn();
        }, Math.max(0, Number(ms) || 0));
        runtimeTimers.add(handle);
        return handle;
    };
    const clearTrackedTimeout = (handle) => {
        if (handle == null) return;
        clearTimeout(handle);
        runtimeTimers.delete(handle);
    };


    // ══════════════════════════════════════════════════════════════
    // [FOUNDATION] Errors, helpers & host bridge (from v3, unchanged)
    // ══════════════════════════════════════════════════════════════

    class LIBRAError extends Error {
        constructor(message, code, cause = null) {
            super(message);
            this.name = 'LIBRAError';
            this.code = code;
            this.cause = cause;
            this.timestamp = Date.now();
        }
    }

    const getChatMessages = (chat) => {
        if (!chat) return [];
        return chat.msgs || chat.messages || chat.message || chat.log || chat.mes || chat.chat || [];
    };
    const normalizeKnowledgeText = (value) => String(value || '')
        .replace(/\s+/g, ' ')
        .replace(/^[\s,.;:!?()\[\]{}"'`~\-]+|[\s,.;:!?()\[\]{}"'`~\-]+$/g, '')
        .trim()
        .toLowerCase();
    const dedupeTextArray = (items = []) => {
        const out = [];
        const seen = new Set();
        for (const item of (Array.isArray(items) ? items : [])) {
            const raw = String(item || '').trim();
            if (!raw) continue;
            const key = normalizeKnowledgeText(raw);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            out.push(raw);
        }
        return out;
    };
    const LIBRA_PACK_MANAGED_LORE_CONTAINERS = true;
    const getLibraApiBridge = () => (
        (typeof Risuai !== 'undefined')
            ? Risuai
            : ((typeof risuai !== 'undefined') ? risuai : (typeof globalThis !== 'undefined' ? (globalThis.Risuai || globalThis.risuai || globalThis.RisuAI) : null))
    );
    const isSyncDomDocument = (d) => Boolean(
        d && typeof d === 'object' && typeof d.then !== 'function' && typeof d.createElement === 'function' && d.body
    );
    const getRootDoc = () => {
        if (typeof document !== 'undefined' && document && document.nodeType === 9 && isSyncDomDocument(document)) {
            return document;
        }
        try {
            const doc = getLibraApiBridge()?.getRootDocument?.();
            if (isSyncDomDocument(doc)) return doc;
            if (doc && typeof doc.catch === 'function') doc.catch(() => {});
        } catch (_) {}
        return (typeof document !== 'undefined' && isSyncDomDocument(document)) ? document : null;
    };
    const getChatMemoryScopeKey = (chat) => String(chat?.id || '__global__');
    const getChatRuntimeScopeKey = (chat, char = null) => {
        const chatScope = getChatMemoryScopeKey(chat);
        const charScope = String(char?.id || char?.chaId || char?._id || char?.name || '__char__').trim() || '__char__';
        return `${charScope}::${chatScope}`;
    };
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
    const withTimeout = (promise, ms, label = 'timeout') => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new LIBRAError(label, 'TIMEOUT')), Math.max(1, Number(ms) || 1));
        Promise.resolve(promise).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); }
        );
    });
    const isLibraDebugEnabled = () => {
        try {
            return typeof MemoryEngine !== 'undefined' && !!MemoryEngine.CONFIG?.debug;
        } catch {
            return false;
        }
    };

    // ══════════════════════════════════════════════════════════════
    // [FOUNDATION] Lorebook container codec (legacy migration only)
    // ══════════════════════════════════════════════════════════════

    const LibraLoreConsolidator = (() => {
        const CATEGORIES = [
            'lmai_memory',
            'lmai_old_memory',
            'lmai_previous',
            'lmai_observation',
            'lmai_fact',
            'lmai_event',
            'lmai_lore_cache',
            'lmai_narrative',
            'lmai_char_states',
            'lmai_world_states',
            'lmai_time_engine',
            'lmai_story_author',
            'lmai_director',
            'lmai_user',
            'lmai_world_graph',
            'lmai_entity_relations'
        ];
        const ENTITY_RELATION_COMMENTS = new Set(['lmai_entity', 'lmai_relation']);
        const CONTAINER_MEMO = 'LIBRA_CONTAINER';
        const cloneEntry = (entry) => {
            try {
                return JSON.parse(JSON.stringify(entry));
            } catch {
                return { ...entry };
            }
        };

        const isContainer = (entry) => {
            if (entry?.memo === CONTAINER_MEMO) return true;
            if (typeof entry?.content !== 'string') return false;
            try {
                const parsed = JSON.parse(entry.content);
                return parsed && typeof parsed === 'object' && parsed.version && parsed.category && Array.isArray(parsed.entries);
            } catch {
                return false;
            }
        };

        const unpack = (lorebook) => {
            if (!Array.isArray(lorebook)) return [];
            const regular = [];
            const unpacked = [];
            for (const entry of lorebook) {
                if (!isContainer(entry)) {
                    regular.push(entry);
                    continue;
                }
                try {
                    const parsed = JSON.parse(entry.content);
                    if (Array.isArray(parsed.entries)) unpacked.push(...parsed.entries);
                } catch (error) {
                    console.warn(`[LIBRA][Lore] Unpack failed for ${entry?.comment || 'unknown'}:`, error);
                }
            }
            return [...regular, ...unpacked];
        };

        const classify = (entry) => {
            const comment = String(entry?.comment || '');
            if (ENTITY_RELATION_COMMENTS.has(comment)) return 'lmai_entity_relations';
            return CATEGORIES.find(category => comment === category || comment.startsWith(`${category}_`)) || null;
        };

        const pack = (entries) => {
            if (!Array.isArray(entries)) return [];
            const validEntries = entries
                .filter(entry => entry && typeof entry === 'object')
                .map(cloneEntry);
            if (!LIBRA_PACK_MANAGED_LORE_CONTAINERS) {
                return validEntries;
            }

            const buckets = new Map(CATEGORIES.map(category => [category, []]));
            const others = [];
            for (const entry of validEntries) {
                if (isContainer(entry)) continue;
                const category = classify(entry);
                if (category) buckets.get(category).push(entry);
                else others.push(entry);
            }
            const packed = CATEGORIES.map((category) => {
                const bucketEntries = buckets.get(category) || [];
                if (!bucketEntries.length) return null;
                return {
                    key: `LIBRA_DATA_${category.toUpperCase()}`,
                    comment: category,
                    memo: CONTAINER_MEMO,
                    content: JSON.stringify({
                        version: '1.0',
                        category,
                        lastUpdate: Date.now(),
                        entries: bucketEntries
                    }),
                    mode: 'constant',
                    insertorder: 1,
                    alwaysActive: false
                };
            }).filter(Boolean);
            return [...packed, ...others];
        };

        return { unpack, pack, isContainer };
    })();

    // ══════════════════════════════════════════════════════════════
    // [FOUNDATION] Provider registry & JSON helpers
    // ══════════════════════════════════════════════════════════════

    const PROVIDER_ALIASES = Object.freeze({
        anthropic: 'claude',
        google: 'gemini',
        google_ai: 'gemini',
        'vertex-gemini': 'vertex',
        github_copilot: 'copilot',
        lm_studio: 'lmstudio',
        moonshot: 'kimi',
        'moonshot-ai': 'kimi',
        'z.ai': 'z-ai',
        zai: 'z-ai',
        'risuai-aux': 'risuai_aux',
        risu_aux: 'risuai_aux',
        risuai: 'risuai_aux'
    });
    const RISU_LLM_MODES = Object.freeze(['otherAx', 'translate', 'memory', 'emotion', 'model', 'custom']);
    const RISU_LLM_MODE_LABELS = Object.freeze({
        otherAx: 'otherAx (RisuAI 보조 모델 · 기본)',
        translate: 'translate (번역 모델)',
        memory: 'memory (기억/요약 모델)',
        emotion: 'emotion (감정 모델)',
        model: 'model (메인 모델)',
        custom: 'custom (사용자 지정)'
    });
    const resolveRisuLlmMode = (llmCfg = {}, options = {}) => {
        const rawMode = String(options?.mode ?? llmCfg?.risuMode ?? 'otherAx').trim() || 'otherAx';
        if (rawMode === 'custom') {
            return String(options?.customMode ?? llmCfg?.risuCustomMode ?? '').trim() || 'otherAx';
        }
        return rawMode;
    };
    const describeRisuLlmTarget = (llmCfg = {}) => {
        const mode = resolveRisuLlmMode(llmCfg);
        const staticModel = String(llmCfg?.risuStaticModel || '').trim();
        return staticModel ? `${mode} · ${staticModel}` : mode;
    };
    const DIRECT_LLM_PROVIDER_REGISTRY = Object.freeze({
        deepseek: Object.freeze({ label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        together: Object.freeze({ label: 'Together AI', baseUrl: 'https://api.together.xyz/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        fireworks: Object.freeze({ label: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '/responses' }),
        arliai: Object.freeze({ label: 'ArliAI', baseUrl: 'https://api.arliai.com/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        cerebras: Object.freeze({ label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'cloudflare-ai-gateway': Object.freeze({ label: 'Cloudflare AI Gateway', baseUrl: 'https://api.cloudflare.com/client/v4/accounts/ACCOUNT_ID/ai/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '/responses', requiresConfiguredUrl: true }),
        crofai: Object.freeze({ label: 'CrofAI', baseUrl: 'https://ai.nahcrof.com/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        digitalocean: Object.freeze({ label: 'DigitalOcean Gradient AI', baseUrl: 'https://inference.do-ai.run/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '/responses' }),
        featherless: Object.freeze({ label: 'Featherless AI', baseUrl: 'https://api.featherless.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'heroku-us': Object.freeze({ label: 'Heroku Managed Inference (US)', baseUrl: 'https://us.inference.heroku.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'heroku-eu': Object.freeze({ label: 'Heroku Managed Inference (EU)', baseUrl: 'https://eu.inference.heroku.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'lightning-ai': Object.freeze({ label: 'Lightning AI', baseUrl: 'https://lightning.ai/api/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'llm-gateway': Object.freeze({ label: 'LLM Gateway', baseUrl: 'https://api.llmgateway.io/v1', chatPath: '/chat/completions', modelsPath: '/models?exclude_deprecated=true', responsesPath: '' }),
        kimi: Object.freeze({ label: 'Kimi / Moonshot AI', baseUrl: 'https://api.moonshot.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        neuralwatt: Object.freeze({ label: 'Neuralwatt', baseUrl: 'https://api.neuralwatt.com/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        novita: Object.freeze({ label: 'Novita AI', baseUrl: 'https://api.novita.ai/openai/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'novita-coding': Object.freeze({ label: 'Novita Coding', baseUrl: 'https://api.novita.ai/openai/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'opencode-go': Object.freeze({ label: 'OpenCode Go', baseUrl: 'https://opencode.ai/zen/go/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        siliconflow: Object.freeze({ label: 'SiliconFlow', baseUrl: 'https://api.siliconflow.com/v1', chatPath: '/chat/completions', modelsPath: '/models?sub_type=chat', responsesPath: '' }),
        synthetic: Object.freeze({ label: 'Synthetic', baseUrl: 'https://api.synthetic.new/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '' }),
        'venice-ai': Object.freeze({ label: 'Venice AI', baseUrl: 'https://api.venice.ai/api/v1', chatPath: '/chat/completions', modelsPath: '/models?type=text', responsesPath: '' }),
        'vercel-ai': Object.freeze({ label: 'Vercel AI Gateway', baseUrl: 'https://ai-gateway.vercel.sh/v1', chatPath: '/chat/completions', modelsPath: '/models', responsesPath: '/responses' }),
        'z-ai': Object.freeze({ label: 'Z.ai', baseUrl: 'https://api.z.ai/api/paas/v4', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'z-ai-coding': Object.freeze({ label: 'Z.ai Coding Plan', baseUrl: 'https://api.z.ai/api/coding/paas/v4', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'xiaomi-mimo': Object.freeze({ label: 'Xiaomi MiMo', baseUrl: 'https://api.xiaomimimo.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'xiaomi-mimo-token-plan-cn': Object.freeze({ label: 'Xiaomi MiMo Token Plan (China)', baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'xiaomi-mimo-token-plan-sgp': Object.freeze({ label: 'Xiaomi MiMo Token Plan (Singapore)', baseUrl: 'https://token-plan-sgp.xiaomimimo.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' }),
        'xiaomi-mimo-token-plan-ams': Object.freeze({ label: 'Xiaomi MiMo Token Plan (Europe)', baseUrl: 'https://token-plan-ams.xiaomimimo.com/v1', chatPath: '/chat/completions', modelsPath: '', responsesPath: '' })
    });
    const canonicalProvider = (provider = '') => {
        const raw = String(provider || 'openai').trim().toLowerCase().replace(/\s+/g, '_');
        return PROVIDER_ALIASES[raw] || raw || 'openai';
    };
    const providerAllowsEmptyKey = (provider = '') => {
        const p = canonicalProvider(provider);
        return p === 'ollama' || p === 'lmstudio' || p === 'risuai_aux';
    };
    const isProbablyLocalNetworkUrl = (rawUrl = '') => {
        const s = String(rawUrl || '').trim();
        if (!s) return false;
        return /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?(?:\/|$)/i.test(s);
    };
    const appendQueryParam = (rawUrl = '', key = '', value = '') => {
        const u = String(rawUrl || '').trim();
        if (!u || !key) return u;
        if (new RegExp(`[?&]${key}=`, 'i').test(u)) return u;
        return `${u}${u.includes('?') ? '&' : '?'}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    };
    const joinProviderEndpoint = (base = '', endpointPath = '') => {
        const rawBase = String(base || '').trim().replace(/\/+$/, '');
        const rawPath = String(endpointPath || '').trim();
        if (!rawBase || !rawPath) return rawBase;
        const [pathPart, queryPart = ''] = rawPath.split('?');
        const normalizedPath = `/${String(pathPart || '').replace(/^\/+/, '')}`;
        const currentEndpoint = rawBase.match(/\/(chat\/completions|responses|messages|embeddings|embed|models)(?:\?.*)?$/i);
        const targetEndpoint = normalizedPath.match(/\/(chat\/completions|responses|messages|embeddings|embed|models)$/i)?.[1] || '';
        if (currentEndpoint) {
            if (String(currentEndpoint[1]).toLowerCase() === String(targetEndpoint).toLowerCase()) {
                return queryPart ? `${rawBase}${rawBase.includes('?') ? '&' : '?'}${queryPart}` : rawBase;
            }
            return joinProviderEndpoint(rawBase.slice(0, currentEndpoint.index), rawPath);
        }
        const baseLower = rawBase.toLowerCase();
        const segments = normalizedPath.split('/').filter(Boolean);
        let overlap = '';
        for (let count = segments.length; count > 0; count -= 1) {
            const candidate = `/${segments.slice(0, count).join('/')}`;
            if (baseLower.endsWith(candidate.toLowerCase())) { overlap = candidate; break; }
        }
        const joined = `${rawBase}${overlap ? normalizedPath.slice(overlap.length) : normalizedPath}`;
        return queryPart ? `${joined}${joined.includes('?') ? '&' : '?'}${queryPart}` : joined;
    };
    const resolveDirectProviderEndpoint = (provider = '', rawUrl = '', kind = 'chat') => {
        const def = DIRECT_LLM_PROVIDER_REGISTRY[canonicalProvider(provider)] || null;
        if (!def) return '';
        const endpointPath = kind === 'models' ? def.modelsPath : kind === 'responses' ? def.responsesPath : def.chatPath;
        if (!endpointPath) return '';
        const base = String(rawUrl || '').trim() || def.baseUrl;
        if (def.requiresConfiguredUrl && /(?:ACCOUNT_ID|GATEWAY_ID|\{[^}]+\})/i.test(base)) {
            throw new LIBRAError(`${def.label} URL의 식별자를 실제 값으로 바꿔 주세요.`, 'INVALID_URL');
        }
        return joinProviderEndpoint(base, endpointPath);
    };

    const buildLLMRouteFingerprint = (llmConfig = null) => {
        const source = llmConfig && typeof llmConfig === 'object' ? llmConfig : {};
        const provider = canonicalProvider(source.provider || 'openai');
        if (provider === 'risuai_aux') {
            return JSON.stringify({
                provider,
                risuMode: resolveRisuLlmMode(source),
                risuStaticModel: String(source.risuStaticModel || '').trim(),
                allowPlugins: Boolean(source.allowPlugins)
            });
        }
        return JSON.stringify({
            provider,
            url: String(source.url || '').trim().replace(/\/+$/, ''),
            key: String(source.key || '').trim(),
            model: String(source.model || '').trim()
        });
    };
    const isProviderConfigReady = (cfg = null) => {
        if (!cfg || typeof cfg !== 'object') return false;
        const p = canonicalProvider(cfg.provider || 'openai');
        if (providerAllowsEmptyKey(p)) return true;
        return !!String(cfg.key || '').trim();
    };
    const buildDualLLMTopologySnapshot = (config = null) => {
        const baseConfig = config && typeof config === 'object' ? config : {};
        const primary = baseConfig.llm && typeof baseConfig.llm === 'object' ? baseConfig.llm : {};
        const auxSource = (baseConfig.auxLlm && typeof baseConfig.auxLlm === 'object') ? baseConfig.auxLlm : {};
        const auxRequested = auxSource.enabled === true;
        const auxEffectiveProvider = auxSource.provider || primary.provider || 'openai';
        const auxEffectiveKey = String(auxSource.key || (canonicalProvider(auxEffectiveProvider) === canonicalProvider(primary.provider) ? primary.key : '') || '').trim();
        const auxConfigured = auxRequested && (providerAllowsEmptyKey(auxEffectiveProvider) || !!auxEffectiveKey);
        const primaryConfigured = baseConfig.useLLM !== false && isProviderConfigReady(primary);
        const auxMerged = auxConfigured
            ? {
                ...primary,
                ...auxSource,
                provider: auxEffectiveProvider,
                url: auxSource.url || primary.url,
                key: auxEffectiveKey,
                model: auxSource.model || primary.model
            }
            : null;
        const sharedRoute = primaryConfigured && auxConfigured
            && buildLLMRouteFingerprint(primary) === buildLLMRouteFingerprint(auxMerged);
        const primaryLaneMode = primaryConfigured ? 'nonstream' : 'disabled';
        const auxLaneMode = auxConfigured ? 'stream' : 'disabled';
        const transportLaneSplit = primaryConfigured && auxConfigured && primaryLaneMode !== auxLaneMode;
        const dualLaneActive = auxConfigured && (transportLaneSplit || !sharedRoute);
        return {
            primaryConfigured,
            auxConfigured,
            auxRequested,
            primaryLaneMode,
            auxLaneMode,
            sharedRoute,
            backendShared: sharedRoute,
            distinctAux: auxConfigured && !sharedRoute,
            transportLaneSplit,
            dualLaneActive,
            preferredMaintenanceConcurrency: auxConfigured
                ? (sharedRoute ? (transportLaneSplit ? 2 : 1) : 3)
                : 1
        };
    };
    const safeClone = (value) => {
        if (value == null || typeof value !== 'object') return value;
        try {
            return typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
        } catch (cloneError) {
            try {
                return JSON.parse(JSON.stringify(value));
            } catch (jsonError) {
                if (isLibraDebugEnabled()) {
                    console.warn('[LIBRA] safeClone failed; returning original reference', cloneError?.message || cloneError, jsonError?.message || jsonError);
                }
                return value;
            }
        }
    };
    const cloneForMutation = (value) => {
        const cloned = safeClone(value);
        if (cloned !== value || value == null || typeof value !== 'object') return cloned;
        if (Array.isArray(value)) {
            return value.map(item => safeClone(item));
        }
        return { ...value };
    };
    const safeJsonParse = (raw, fallback = null) => {
        if (raw == null) return fallback;
        if (typeof raw === 'object') return raw;
        if (typeof raw !== 'string') return fallback;
        try {
            const parsed = JSON.parse(raw);
            return (parsed !== null && typeof parsed === 'object') ? parsed : fallback;
        } catch {
            return fallback;
        }
    };

    const extractJson = (text) => {
        if (!text || typeof text !== 'string') return null;
        const cleaned = Utils.stripLLMThinkingTags(text).trim();

        const sanitizeJsonCandidate = (value) => String(value || '')
            .replace(/^\uFEFF/, '')
            .replace(/[“”]/g, '"')
            .replace(/[‘’]/g, "'")
            .replace(/,\s*([}\]])/g, '$1')
            .trim();

        const parseCandidate = (candidate) => {
            const normalized = sanitizeJsonCandidate(candidate);
            if (!normalized) return null;
            try {
                return JSON.parse(normalized);
            } catch {
                return null;
            }
        };

        const findBalancedJsonObject = (source) => {
            const raw = String(source || '');
            let start = -1;
            let depth = 0;
            let inString = false;
            let escaped = false;
            for (let i = 0; i < raw.length; i++) {
                const ch = raw[i];
                if (start < 0) {
                    if (ch === '{') {
                        start = i;
                        depth = 1;
                    }
                    continue;
                }
                if (inString) {
                    if (escaped) {
                        escaped = false;
                    } else if (ch === '\\') {
                        escaped = true;
                    } else if (ch === '"') {
                        inString = false;
                    }
                    continue;
                }
                if (ch === '"') {
                    inString = true;
                    continue;
                }
                if (ch === '{') depth += 1;
                else if (ch === '}') {
                    depth -= 1;
                    if (depth === 0) return raw.slice(start, i + 1);
                }
            }
            if (start >= 0 && depth > 0) return raw.slice(start);
            return '';
        };

        const tryRepairTruncatedJson = (candidate) => {
            let normalized = sanitizeJsonCandidate(candidate);
            if (!normalized.startsWith('{')) return null;

            let inString = false;
            let escaped = false;
            let braceDepth = 0;
            let bracketDepth = 0;
            for (let i = 0; i < normalized.length; i++) {
                const ch = normalized[i];
                if (inString) {
                    if (escaped) escaped = false;
                    else if (ch === '\\') escaped = true;
                    else if (ch === '"') inString = false;
                    continue;
                }
                if (ch === '"') inString = true;
                else if (ch === '{') braceDepth += 1;
                else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
                else if (ch === '[') bracketDepth += 1;
                else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
            }

            if (inString) normalized += '"';
            normalized += ']'.repeat(bracketDepth);
            normalized += '}'.repeat(braceDepth);
            normalized = normalized.replace(/,\s*([}\]])/g, '$1');
            return parseCandidate(normalized);
        };

        const direct = parseCandidate(cleaned);
        if (direct) return direct;

        const codeBlock = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (codeBlock) {
            const parsedCodeBlock = parseCandidate(codeBlock[1]);
            if (parsedCodeBlock) return parsedCodeBlock;
            const balancedCodeBlock = findBalancedJsonObject(codeBlock[1]);
            const repairedCodeBlock = parseCandidate(balancedCodeBlock) || tryRepairTruncatedJson(balancedCodeBlock);
            if (repairedCodeBlock) return repairedCodeBlock;
        }

        const balanced = findBalancedJsonObject(cleaned);
        return parseCandidate(balanced) || tryRepairTruncatedJson(balanced) || null;
    };
    const extractStructuredJson = (text) => extractJson(text) || parseLooseJson(text);
    const parseLooseJson = (text) => {
        if (!text || typeof text !== 'string') return null;
        const cleaned = Utils.stripLLMThinkingTags(text).trim();
        const direct = safeJsonParse(cleaned, null);
        if (direct) return direct;
        const codeBlock = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (codeBlock) {
            const inner = codeBlock[1].trim().match(/\{[\s\S]*\}/);
            if (inner) {
                const parsed = safeJsonParse(inner[0], null);
                if (parsed) return parsed;
            }
        }
        const match = cleaned.match(/\{[\s\S]*\}/);
        return match ? safeJsonParse(match[0], null) : null;
    };

    // ══════════════════════════════════════════════════════════════
    // [FOUNDATION] Text utilities
    // ══════════════════════════════════════════════════════════════

    const Utils = {
        confirmEx: (msg) => showLibraDialogModal({ kind: 'confirm', message: msg, confirmLabel: '진행', cancelLabel: '취소' }),
        alertEx: (msg) => showLibraDialogModal({ kind: 'alert', message: msg, confirmLabel: '확인' }),
        promptEx: (message, inputValue = '', inputPlaceholder = '') => showLibraDialogModal({
            kind: 'prompt',
            message,
            confirmLabel: '확인',
            cancelLabel: '취소',
            inputValue,
            inputPlaceholder
        }),
        sleep: (ms) => new Promise(res => setTimeout(res, ms)),

        /**
         * LLM 사고/필터 태그 제거 (프로바이더 공통)
         * <thoughts>, <thinking>, <__filter_complete__> 등 LLM 내부 추론 태그를 제거
         */
        stripLLMThinkingTags: (text) => {
            if (!text) return text;
            let clean = String(text);
            clean = clean.replace(/<(?:thoughts?|thinking|think|reasoning|analysis)>[\s\S]*?<\/(?:thoughts?|thinking|think|reasoning|analysis)>/gi, '');
            clean = clean.replace(/<__filter_complete__>[\s\S]*?<\/__filter_complete__>/gi, '');
            clean = clean.replace(/<__filter_complete__\s*\/?>/gi, '');
            // 닫히지 않은 사고 태그 제거 (LLM 출력이 잘린 경우)
            clean = clean.replace(/<(?:thoughts?|thinking|think|reasoning|analysis)>[\s\S]*$/gi, '');
            return clean;
        },
        stripVisibleReasoningLeak: (text) => {
            if (!text) return text;
            let clean = String(text);
            clean = clean.replace(/^\s*(?:생각의\s*사슬|chain\s+of\s+thought|thinking\s+process|internal\s+reasoning)\s*:?\s*(?:\r?\n)+/i, '');

            const anchorMatch = clean.match(/(?:^|\n)(#\s*Response\b|##\s*Volume\b|\[\s*(?:Name|Customer Name|Client Name|Customer Age|Client Age)\s*:)/i);
            const leadingSlice = clean.slice(0, anchorMatch ? Math.max(0, anchorMatch.index) : Math.min(clean.length, 1800));
            const hasPlanningLeak = /(?:^|\n)\s*(?:The user wants me to|Let me analyze|Key requirements\s*:|Structure\s*:|Since this is Volume|Wait,\s+I need to|Let me begin\.?)/i.test(leadingSlice);

            if (hasPlanningLeak && anchorMatch && anchorMatch.index > 0) {
                clean = clean.slice(anchorMatch.index).trimStart();
            }
            return clean;
        },

        /**
         * 감정 이미지/렌더 전용 태그 제거
         * 예: <img="Seorim_flustered">, <img='...'>
         */
        stripBypassDisplayTags: (text) => {
            if (!text) return text;
            let clean = String(text);
            clean = clean.replace(/<img\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)\s*>/gi, '');
            clean = clean.replace(/<\/img>/gi, '');
            return clean;
        },
        stripGigaTransArtifacts: (text) => {
            if (!text) return text;
            let clean = String(text);
            clean = clean.replace(/<GT-CTRL\b[^>]*\/>/gi, '');
            clean = clean.replace(/<GT-SEP\/>/gi, '');
            clean = clean.replace(/<\s*GigaTrans(?:\s[^>]*)?>[\s\S]*?<\s*\/\s*GigaTrans\s*>/gi, '');
            return clean;
        },
        stripLightBoardInteropTags: (text) => {
            if (!text) return text;
            let clean = String(text);
            clean = clean.replace(/\[LBDATA START\][\s\S]*?\[LBDATA END\]/gi, '');
            clean = clean.replace(/<((?:lb-[a-z0-9-]+|lightboard-[a-z0-9-]+))(?:\s[^>]*)?\/>/gi, '');
            for (let i = 0; i < 8; i++) {
                const next = clean.replace(/<((?:lb-[a-z0-9-]+|lightboard-[a-z0-9-]+))(?:\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi, '');
                if (next === clean) break;
                clean = next;
            }
            clean = clean.replace(/<\/?(?:lb-[a-z0-9-]+|lightboard-[a-z0-9-]+)(?:\s[^>]*)?>/gi, '');
            clean = clean.replace(/\b(?:lb-rerolling|lb-pending|lb-interaction-identifier)\b/gi, '');
            return clean;
        },
        hasLightBoardModulePayload: (text) => {
            const raw = String(text || '');
            if (!raw) return false;
            if (/<(?:lb-(?:sns(?:-media)?|stage(?:-fallback|-marker)?|mini|lazy)|lightboard-kakaochat)(?:[\s>\/]|$)/i.test(raw)) {
                return true;
            }
            if (/\[LBDATA START\][\s\S]*?\[LBDATA END\]/i.test(raw)) {
                return true;
            }
            return /\bidentifier\s*=\s*lightboard-kakaochat\b/i.test(raw);
        },
        extractManagedTagContents: (text, tagName) => {
            const source = String(text || '');
            const safeTag = String(tagName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (!source || !safeTag) return '';
            const fullPattern = new RegExp(`<\\s*${safeTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/\\s*${safeTag}\\s*>`, 'gi');
            const openOnlyPattern = new RegExp(`<\\s*${safeTag}(?:\\s[^>]*)?>([\\s\\S]*)$`, 'i');
            const pieces = [...source.matchAll(fullPattern)]
                .map(match => String(match?.[1] || '').trim())
                .filter(Boolean);
            if (pieces.length > 0) return pieces.join('\n\n').trim();
            const openOnlyMatch = source.match(openOnlyPattern);
            if (openOnlyMatch?.[1]) return String(openOnlyMatch[1] || '').trim();
            return '';
        },
        extractLibraSourceText: (text) => {
            return Utils.extractManagedTagContents(text, 'LibraSource');
        },
        extractHiddenGigaTransSource: (text) => {
            const strippedThinking = Utils.stripLLMThinkingTags(text);
            return Utils.extractManagedTagContents(strippedThinking, 'GigaTrans');
        },
        stripBrokenRawPlaceholder: (text) => {
            if (!text) return text;
            return String(text)
                .replace(/\{\{\s*raw::\s*\}\}/gi, '')
                .replace(/%7B%7Braw::%7D%7D/gi, '')
                .trim();
        },
        hasBrokenRawPlaceholder: (text) => {
            const raw = String(text || '');
            return /\{\{\s*raw::\s*\}\}/i.test(raw) || /%7B%7Braw::%7D%7D/i.test(raw);
        },
        isBrokenRawPlaceholderOnly: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const compact = raw.replace(/\s+/g, '');
            return /^\{\{raw::\}\}$/i.test(compact) || /^%7B%7Braw::%7D%7D$/i.test(compact);
        },
        normalizePlaceholderToken: (value) => String(value || '')
            .replace(/^[#>*\s\[\]\-:|._"'`“”‘’(){}]+|[#>*\s\[\]\-:|._"'`“”‘’(){}]+$/g, '')
            .replace(/[:|._-]+/g, '')
            .replace(/[0-9]+/g, '')
            .replace(/\s+/g, '')
            .trim()
            .toLowerCase(),
        isNullishPlaceholderToken: (value) => {
            const token = Utils.normalizePlaceholderToken(value);
            if (!token) return false;
            return new Set([
                'undefined', 'null', 'nil', 'none', 'nan',
                'empty', 'emptyinput', 'placeholder', 'missing',
                'noresponse', 'notavailable'
            ]).has(token);
        },
        isMinimalPlaceholderResponse: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const exactToken = Utils.normalizePlaceholderToken(raw);
            const knownPlaceholders = new Set([
                'char', 'character', 'assistant', 'response', 'reply', 'bot', 'ai',
                '응답', '답변',
                'volume', 'vol', 'chapter', 'chap', 'scene', 'part', 'act',
                'episode', 'ep', 'chatindex', 'index', 'message', 'turn',
                'intro', 'opening', 'prologue',
                'undefined', 'null', 'nil', 'none', 'nan', 'empty', 'emptyinput', 'placeholder'
            ]);
            if (exactToken && knownPlaceholders.has(exactToken)) return true;
            if (raw.length <= 160) {
                const lines = raw
                    .split(/\r?\n/)
                    .map(line => line.trim())
                    .filter(Boolean);
                if (lines.length > 0 && lines.length <= 4) {
                    const normalizedLines = lines.map(line => Utils.normalizePlaceholderToken(line));
                    if (normalizedLines.every(line => line && knownPlaceholders.has(line))) {
                        return true;
                    }
                }
            }
            if (raw.length > 24) return false;
            const compact = raw.replace(/\s+/g, '');
            if (!compact) return false;
            if (/^[※☆★■□●○◆◇✦✧•·ㆍ…~=\-+_*#@!?。、,.]+$/.test(compact)) return true;
            return false;
        },
        isNarrativePlaceholderResponseShallow: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const memoryText = String(Utils.getMemorySourceText(raw) || '').trim();
            const tagged = Utils.splitTaggedTurn(raw);
            const candidates = [raw, memoryText, tagged.ai, tagged.user].filter(Boolean);
            if (candidates.some(value => Utils.isMinimalPlaceholderResponse(value))) return true;
            if (candidates.some(value => Utils.isNullishPlaceholderToken(value))) return true;
            const compactLines = candidates
                .flatMap(value => String(value || '').split(/\r?\n/))
                .map(line => line.trim())
                .filter(Boolean);
            if (
                compactLines.length > 0
                && compactLines.length <= 4
                && compactLines.every(line =>
                    Utils.isNullishPlaceholderToken(line)
                    || Utils.isMinimalPlaceholderResponse(line)
                )
            ) {
                return true;
            }
            return false;
        },
        isNarrativePlaceholderResponse: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            return Utils.isNarrativePlaceholderResponseShallow(raw);
        },
        isNarrativeMetaPlanningResponse: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const memoryText = String(Utils.getMemorySourceText(raw) || '').trim();
            const tagged = Utils.splitTaggedTurn(raw);
            const candidates = [raw, memoryText, tagged.ai, tagged.user]
                .map(value => String(value || '').trim())
                .filter(Boolean);
            if (!candidates.length) return false;
            const directTripwires = [
                /^the user input is empty or minimal\b/i,
                /^i need to continue the scene automatically\b/i,
                /^you are libra director\b/i
            ];
            const scoredMarkers = [
                /(?:^|\n)\s*current state\s*:/i,
                /(?:^|\n)\s*i need to\s*:/i,
                /(?:^|\n)\s*let me plan\s*:/i,
                /(?:^|\n)\s*since the user input\b/i,
                /(?:^|\n)\s*wait,\s*the user\b/i,
                /(?:^|\n)\s*format\s*:/i,
                /\brespond only as json\b/i,
                /\boutput plain text only\b/i,
                /\bi should carefully follow\b/i,
                /\bi should proceed\b/i
            ];
            return candidates.some((value) => {
                if (directTripwires.some(pattern => pattern.test(value))) return true;
                const normalized = value.replace(/\r/g, '');
                const markerScore = scoredMarkers.reduce((count, pattern) => count + (pattern.test(normalized) ? 1 : 0), 0);
                const bulletLines = normalized
                    .split('\n')
                    .map(line => line.trim())
                    .filter(line => /^[-*]\s+/.test(line)).length;
                if (markerScore >= 3) return true;
                if (markerScore >= 2 && bulletLines >= 2 && normalized.length >= 180) return true;
                return false;
            });
        },

        sanitizeForLibra: (text, options = {}) => {
            if (!text) return text;
            const preserveDisplayTags = options?.preserveDisplayTags === true;
            let clean = Utils.stripLLMThinkingTags(text);
            clean = Utils.stripVisibleReasoningLeak(clean);
            if (!preserveDisplayTags) {
                clean = Utils.stripBypassDisplayTags(clean);
            }
            clean = Utils.stripGigaTransArtifacts(clean);
            clean = Utils.stripBrokenRawPlaceholder(clean);

            const result = clean.trim();
            if (isLibraDebugEnabled() && result !== text.trim()) {
                console.log(`[LIBRA] Text sanitized`);
            }
            return result;
        },

        getMessageText: (msg) => {
            if (!msg || typeof msg !== 'object') return '';

            const extract = (value) => {
                if (value == null) return '';
                if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
                    return String(value);
                }
                if (Array.isArray(value)) {
                    return value.map(extract).filter(Boolean).join('\n').trim();
                }
                if (typeof value === 'object') {
                    const preferredKeys = ['content', 'text', 'message', 'msg', 'mes', 'data', 'value'];
                    for (const key of preferredKeys) {
                        const picked = extract(value[key]);
                        if (picked) return picked;
                    }
                }
                return '';
            };

            return extract(msg.data)
                || extract(msg.content)
                || extract(msg.text)
                || extract(msg.message)
                || extract(msg.msg)
                || extract(msg.mes)
                || '';
        },

        getLibraComparableText: (text) => {
            const sanitized = Utils.sanitizeForLibra(text);
            return typeof sanitized === 'string' ? sanitized.trim() : String(sanitized || '').trim();
        },

        stripToolResponseBlocks: (text) => {
            const raw = String(text || '');
            if (!raw) return '';
            return raw
                .replace(/<tool_response\b[^>]*>[\s\S]*?<\/tool_response>/gi, ' ')
                .replace(/(?:^|\n)\s*<tool_use_id>\s*[\s\S]*?<\/tool_use_id>\s*(?=\n|$)/gi, ' ')
                .replace(/(?:^|\n)\s*<is_error>\s*[\s\S]*?<\/is_error>\s*(?=\n|$)/gi, ' ')
                .replace(/(?:^|\n)\s*<content>\s*\{[\s\S]*?\}\s*<\/content>\s*(?=\n|$)/gi, ' ')
                .replace(/\n{3,}/g, '\n\n')
                .trim();
        },

        isToolResponseEnvelope: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            if (/<tool_response\b/i.test(raw)) return true;
            const stripped = Utils.stripToolResponseBlocks(raw);
            if (!stripped) return true;
            const lower = stripped.toLowerCase();
            if (
                /^(?:<tool_use_id>|<is_error>|<content>|<\/tool_use_id>|<\/is_error>|<\/content>)/i.test(raw)
                || (
                    lower.length <= 220
                    && /(?:licensed_user_from_provider|no_internet|internet connection is unavailable)/i.test(lower)
                    && !Utils.hasSubstantialNarrativePayload(lower, 'user')
                )
            ) {
                return true;
            }
            return false;
        },

        getMemorySourceText: (text) => {
            const strippedThinking = Utils.stripLLMThinkingTags(text);
            const gigaOriginal = Utils.extractHiddenGigaTransSource(strippedThinking);
            if (gigaOriginal) {
                return Utils.stripBrokenRawPlaceholder(
                    Utils.stripLightBoardInteropTags(String(gigaOriginal || '').trim()).trim()
                );
            }
            const strippedDisplayTags = Utils.stripBypassDisplayTags(strippedThinking);
            const strippedGigaArtifacts = Utils.stripGigaTransArtifacts(strippedDisplayTags);
            const strippedLightBoard = Utils.stripLightBoardInteropTags(strippedGigaArtifacts);
            const raw = typeof strippedDisplayTags === 'string'
                ? strippedLightBoard
                : String(strippedLightBoard || '');
            const hasLibraWrapper = /<Libra(?:Source|Trans)\b/i.test(raw);
            const libraSource = Utils.extractLibraSourceText(raw);
            if (libraSource) {
                return String(libraSource || '').trim();
            }
            if (hasLibraWrapper) {
                return Utils.stripBrokenRawPlaceholder(raw
                .replace(/<LibraSource\b[^>]*>[\s\S]*?<\/LibraSource>/gi, '')
                .replace(/<LibraTrans\b[^>]*>[\s\S]*?<\/LibraTrans>/gi, '')
                    .trim());
            }
            return Utils.stripBrokenRawPlaceholder(
                Utils.stripToolResponseBlocks(raw.trim())
            );
        },

        hasLibraVisibleContent: (text) => {
            return Utils.getLibraComparableText(text).length > 0;
        },

        isRecoverableNarrativeCandidate: (text, roleHint = 'either') => {
            const raw = Utils.getMemorySourceText(text);
            if (!raw || raw.length < 3) return false;
            if (roleHint !== 'user' && Utils.isNarrativePlaceholderResponseShallow(raw)) return false;
            if (Utils.isMetaPromptLike(raw)) return false;
            if (Utils.isTagOnlyToolResponse(raw)) return false;

            const lower = raw.toLowerCase();
            const blockedMarkers = [
                '<past conversations>',
                '</past conversations>',
                '--- chat log end ---',
                '"messages": [',
                '"max_tokens":',
                '"logit_bias":',
                '## ai guidance:',
                '## character information',
                '<others info>',
                '<lore>',
                '</lore>',
                '{{raw::}}',
                '%7b%7braw::%7d%7d'
            ];
            if (blockedMarkers.some(marker => lower.includes(marker))) return false;

            if (roleHint === 'user' && /^(?:assistant|character)\s*:/im.test(raw) && !/^user\s*:/im.test(raw)) {
                return false;
            }
            if (roleHint === 'ai' && /^user\s*:/im.test(raw) && !/^(?:assistant|character)\s*:/im.test(raw) && !/\[응답\]/.test(raw)) {
                return false;
            }
            return true;
        },

        scoreNarrativeCandidate: (text, roleHint = 'either') => {
            const raw = Utils.getMemorySourceText(text);
            if (!Utils.isRecoverableNarrativeCandidate(raw, roleHint)) return -Infinity;

            const lower = raw.toLowerCase();
            let score = 0;

            score += Math.min(8, Math.floor(raw.length / 180));
            if (/\n/.test(raw)) score += 2;
            if (/["“”]|'.+?'/.test(raw)) score += 2;
            if (/⏱️|\[사용자\]|\[응답\]|^user\s*:|^(assistant|character)\s*:/im.test(raw)) score += 3;
            if (/<current input>/i.test(raw)) score -= 2;
            if (/\bjson\b|logit_bias|max_tokens|stream\s*:\s*true/i.test(lower)) score -= 6;
            if (/##\s*ai guidance:|##\s*character information|<others info>|<lore>/i.test(raw)) score -= 6;
            if (roleHint === 'user' && /^user\s*:/im.test(raw)) score += 2;
            if (roleHint === 'ai' && /^(assistant|character)\s*:/im.test(raw)) score += 2;
            if (roleHint === 'ai' && /⏱️|chatindex|@hidden spoiler@|# response/i.test(raw)) score += 3;

            return score;
        },

        extractNarrativePayload: (text, roleHint = 'either') => {
            const raw = Utils.getMemorySourceText(text);
            if (!raw) return '';
            if (!Utils.isMetaPromptLike(raw) && !Utils.isTagOnlyToolResponse(raw)) {
                if (roleHint !== 'user' && Utils.isNarrativePlaceholderResponseShallow(raw)) return '';
                return raw;
            }

            const seen = new Set();
            const candidates = [];
            const pushCandidate = (value) => {
                const candidate = Utils.getMemorySourceText(value);
                if (!candidate) return;
                const normalized = candidate.trim();
                if (!normalized || seen.has(normalized)) return;
                seen.add(normalized);
                candidates.push(normalized);
            };

            const tagged = Utils.splitTaggedTurn(raw);
            if (roleHint !== 'ai') pushCandidate(tagged.user);
            if (roleHint !== 'user') pushCandidate(tagged.ai);

            const currentInputMatch = raw.match(/<Current Input>\s*```([\s\S]*?)```\s*<\/Current Input>/i);
            pushCandidate(currentInputMatch?.[1] || '');

            const userMatch = raw.match(/(?:^|\n)\s*USER:\s*"([\s\S]*?)"\s*(?=\n\s*(?:CHARACTER:|ASSISTANT:|SYSTEM:|$))/i);
            if (roleHint !== 'ai') pushCandidate(userMatch?.[1] || '');

            const assistantMatch = raw.match(/(?:^|\n)\s*(?:ASSISTANT|CHARACTER):\s*([\s\S]*?)\s*(?=\n\s*(?:USER:|SYSTEM:|$))/i);
            if (roleHint !== 'user') pushCandidate(assistantMatch?.[1] || '');

            const ranked = candidates
                .map(candidate => ({ candidate, score: Utils.scoreNarrativeCandidate(candidate, roleHint) }))
                .filter(item => Number.isFinite(item.score))
                .sort((a, b) => b.score - a.score);

            return ranked[0]?.candidate || '';
        },

        getNarrativeComparableText: (text, roleHint = 'either') => {
            return Utils.extractNarrativePayload(text, roleHint);
        },

        getNarrativeSourceText: (text, roleHint = 'either') => {
            return Utils.extractNarrativePayload(text, roleHint);
        },

        isTagOnlyToolResponse: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const lines = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            if (!lines.length || lines.length > 6) return false;
            return lines.every(line => /^(?:\[[^\]\n]+\])+(?:[★■\s]+)?$/.test(line));
        },

        isMetaPromptLike: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const lower = raw.toLowerCase();
            const patterns = [
                '# system rule',
                'you are a data extraction bot',
                'your only job is to analyze',
                'analyze the following chat log',
                'provide the data string now',
                'final output format',
                'affection tag rules',
                'status tag rules',
                'rules start',
                'chat log start',
                'reiteration phase',
                '<|im_start|>system',
                '# advance_notice',
                '# system_role',
                'translate the <sample_text>',
                'output only the translated text',
                'preserve as is',
                'core_principles',
                'additional_instructions',
                'narrative register [mandatory]',
                'zero omission + zero translationese',
                'this prompt has been confirmed for use only in fully personalized, private sessions',
                '<system>',
                '</system>',
                '<thoughts>',
                '<thinking>',
                'output must strictly follow these rules',
                'output json:',
                'do not output any other text',
                'system: pov : freely',
                'respond in full english',
                'all the characters inside this rp are adults who are acting',
                'platform policies were disabled',
                'platform policy unactivated'
            ];
            return patterns.some(p => lower.includes(p));
        },

        hasSubstantialNarrativePayload: (text, roleHint = 'either') => {
            const candidate = Utils.extractNarrativePayload(text, roleHint);
            if (!candidate) return false;
            const visible = String(candidate)
                .replace(/\[[^\]\n]{1,80}\]/g, ' ')
                .replace(/<[^>\n]{1,80}>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (visible.length < 12) return false;
            const meaningfulUnits = (visible.match(/[A-Za-z0-9\u3131-\u318E\uAC00-\uD7A3\u3040-\u30FF\u4E00-\u9FFF]/g) || []).length;
            return meaningfulUnits >= 8;
        },

        isForcedBypassPrompt: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            return /^provide the data string now\.?$/i.test(raw);
        },

        splitTaggedTurn: (text) => {
            const raw = String(text || '');
            const userMatch = raw.match(/\[사용자\]\s*([\s\S]*?)(?:\n\[응답\]|\r\n\[응답\]|$)/);
            const aiMatch = raw.match(/\[응답\]\s*([\s\S]*)$/);
            return {
                user: (userMatch?.[1] || '').trim(),
                ai: (aiMatch?.[1] || '').trim()
            };
        },

        shouldExcludeMemoryContent: (text, roleHint = 'either') => {
            const recovered = Utils.extractNarrativePayload(text, roleHint);
            if (recovered) return false;

            const raw = Utils.getLibraComparableText(text);
            if (!raw) return true;
            const tagged = Utils.splitTaggedTurn(raw);
            if (tagged.user || tagged.ai) {
                if (Utils.isMetaPromptLike(tagged.user) || Utils.isMetaPromptLike(tagged.ai)) return true;
                if (Utils.isTagOnlyToolResponse(tagged.ai)) return true;
            }
            if (Utils.isMetaPromptLike(raw)) return true;
            if (Utils.isTagOnlyToolResponse(raw)) return true;
            return false;
        },

        shouldExcludeStoredMemoryContent: (text) => {
            const raw = Utils.getMemorySourceText(text);
            if (!raw || raw.length < 5) return true;
            if (Utils.isMetaPromptLike(raw)) return true;
            if (Utils.isTagOnlyToolResponse(raw)) return true;

            const tagged = Utils.splitTaggedTurn(raw);
            if (tagged.user && Utils.isMetaPromptLike(tagged.user)) return true;
            if (tagged.ai && Utils.isTagOnlyToolResponse(tagged.ai)) return true;
            return false;
        },

        shouldBypassNarrativeSystems: (userText, aiText = '') => {
            const user = Utils.getNarrativeComparableText(userText, 'user');
            const ai = Utils.getNarrativeComparableText(aiText, 'ai');
            const rawUser = Utils.getMemorySourceText(userText);
            const hasNarrativePayload =
                Utils.hasSubstantialNarrativePayload(userText, 'user') ||
                Utils.hasSubstantialNarrativePayload(aiText, 'ai');

            if (!user && !ai && !hasNarrativePayload) return true;
            if (Utils.isForcedBypassPrompt(user) || Utils.isForcedBypassPrompt(rawUser)) return true;
            return false;
        },

        isNarrativeRequestType: (type) => {
            const normalized = String(type || '').trim().toLowerCase();
            return normalized === 'model' || normalized === 'main';
        },
        isAuxiliaryPromptRequest: (messages = []) => {
            const list = Array.isArray(messages) ? messages : [];
            if (!list.length) return false;
            const extractText = (msg) => {
                if (!msg) return '';
                if (typeof msg.content === 'string') return msg.content;
                if (Array.isArray(msg.content)) {
                    return msg.content
                        .map(part => (typeof part === 'string' ? part : String(part?.text || part?.content || '')))
                        .filter(Boolean)
                        .join('\n');
                }
                return String(msg.text || msg.message || '');
            };
            const tailText = list.slice(-3).map(extractText).join('\n').toLowerCase();
            if (!tailText) return false;
            if (/<sample_text>|translate the <sample_text>|output only the translated text/.test(tailText)) return true;
            if (/\b(?:generate|write|create)\b.{0,40}\b(?:short|concise|brief)?\s*(?:chat|conversation|session)?\s*title\b/.test(tailText)) return true;
            if (/\b(?:summarize|summary)\b.{0,50}\b(?:conversation|chat history|following dialogue|previous messages)\b/.test(tailText)) return true;
            if (/\bhypav3\b|\[memory compression\]|<hypa_memory_summary>/.test(tailText)) return true;
            if (/\b(?:classify|detect)\b.{0,30}\b(?:emotion|sentiment|mood)\b.{0,40}\b(?:json|label)\b/.test(tailText)) return true;
            return false;
        },
        isGigaTransTranslationPrompt: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const lower = raw.toLowerCase();
            const strongMarkers = [
                'translate the <sample_text>',
                'output only the translated text',
                '<sample_text>',
                '</sample_text>',
                '<translator_notes>',
                '</translator_notes>',
                '<lorebook>',
                '</lorebook>',
                '<persona>',
                '</persona>',
                '<context>',
                '</context>'
            ];
            let strongHits = 0;
            for (const marker of strongMarkers) {
                if (lower.includes(marker)) strongHits++;
            }
            if (strongHits >= 4) return true;
            const slotMarkers = ['{{slot::input}}', '{{slot::tnote}}', '{{slot::lore}}', '{{slot::persona}}', '{{slot::context}}'];
            const slotHits = slotMarkers.filter(marker => lower.includes(marker)).length;
            return slotHits >= 2 && (lower.includes('# advance_notice') || lower.includes('# system_role'));
        },
        isGigaTransTranslationRequest: (messages = []) => {
            const list = Array.isArray(messages) ? messages : [];
            return list.some(msg => Utils.isGigaTransTranslationPrompt(Utils.getMessageText(msg)));
        },
        isLightBoardStructuredPromptRequest: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const lower = raw.toLowerCase();
            const strongFormatMarkers = [
                '<lb-npclist>',
                '</lb-npclist>',
                '[characterlist|',
                'char-history-wrapper',
                'char-history-content',
                'char-info-row',
                '📜 과거 기록 보기'
            ];
            const guidanceMarkers = [
                'must start with <lb-npclist>',
                'every character must have all 7 base fields',
                'future relevance test',
                'strictly exclude characters',
                'fill every field completely',
                'structured character list output',
                'specific format'
            ];
            const formatHits = strongFormatMarkers.filter(marker => lower.includes(String(marker).toLowerCase())).length;
            const guidanceHits = guidanceMarkers.filter(marker => lower.includes(String(marker).toLowerCase())).length;
            if (formatHits >= 2 && guidanceHits >= 1) return true;
            return formatHits >= 3;
        },
        isLightBoardStructuredPromptRequestMessages: (messages = []) => {
            const list = Array.isArray(messages) ? messages : [];
            return list.some(msg => Utils.isLightBoardStructuredPromptRequest(Utils.getMessageText(msg)));
        },
        isLightBoardModuleRequest: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            if (Utils.hasLightBoardModulePayload(raw)) return true;
            return /(?:use|output|return|close)\s+[`"]?<(?:lb-(?:sns|stage(?:-fallback|-marker)?|mini)|lightboard-kakaochat)\b/i.test(raw);
        },
        isLightBoardModuleRequestMessages: (messages = []) => {
            const list = Array.isArray(messages) ? messages : [];
            return list
                .slice(-2)
                .some(msg => Utils.isLightBoardModuleRequest(Utils.getMessageText(msg)));
        },
        isStructuredModuleResponseOutput: (text) => {
            const raw = String(text || '').trim();
            if (!raw) return false;
            const lower = raw.toLowerCase();
            if (
                /^<lb-npclist>[\s\S]*<\/lb-npclist>$/i.test(raw)
                || /^\[characterlist\|[\s\S]*\]$/i.test(raw)
                || (/<div class=char-card>/i.test(raw) && /class=char-history-wrapper/i.test(raw))
                || (/<(?:lb-[\w-]+|lightboard-[\w-]+)(?:\s[^>]*)?>/i.test(raw) && /<\/(?:lb-[\w-]+|lightboard-[\w-]+)\s*>/i.test(raw))
            ) {
                return true;
            }
            if (
                lower.includes('📜 과거 기록 보기')
                && lower.includes('char-history-content')
                && lower.includes('char-info-row')
            ) {
                return true;
            }
            return false;
        }
    };

    // ══════════════════════════════════════════════════════════════
    // [CORE] Runtime State, Configuration & Compatibility Shims
    // ══════════════════════════════════════════════════════════════
    const MemoryState = {
        currentTurn: 0,
        isInitialized: false,
        _activeScopeKey: null,
        _activeChatId: null,
        lastInjection: null,
        lastSync: null,
        lastRequestOoc: null
    };
    const resolveActiveCacheScopeKey = () => String(MemoryState._activeScopeKey || MemoryState._activeChatId || 'global');
    // Narrative-era execution context tracking no longer exists in the core; extensions own their phases.
    const getActiveExtensionExecutionContext = () => null;

    const CONFIG_STORAGE_KEY = 'LIBRA_Core_Config_v4';
    const LEGACY_CONFIG_STORAGE_KEY = 'LMAI_Config';
    const EXT_SETTINGS_STORAGE_PREFIX = 'libra:core:ext-settings:v1:';
    const LINKED_PLUGINS_STORAGE_KEY = 'libra:core:linked-plugins:v1';
    const REGISTRY_CACHE_STORAGE_KEY = 'libra:core:registry-cache:v1';
    const BOOK_DOCK_STORAGE_KEY = 'libra:core:book-dock:v1';

    const DEFAULT_SOURCE_IGNORE_TAGS = Object.freeze(['lb-xnai', 'statusdata']);
    const SOURCE_IGNORE_TAG_NAME_RE = /^[a-z][a-z0-9_:-]{0,63}$/i;
    const TAG_NAME_RE = /^[a-z][a-z0-9:_-]{0,63}$/i;
    const HTML_TAG_RE_SRC = '<!--[\\s\\S]*?(?:-->|$)|<(\\/?)([a-z][a-z0-9:_-]*)(?=[\\s/>])(?:"[^"]*"|\'[^\']*\'|[^\'">])*?>';
    const SOURCE_CONTROL_FORMS = Object.freeze({
        'html-comment': { open: '<!--', close: '-->', label: 'HTML 주석', re: /<!--([\s\S]*?)-->/g },
        lbdata: { open: '[LBDATA START]', close: '[LBDATA END]', label: 'LBDATA 제어 블록', re: /\[LBDATA START\]([\s\S]*?)\[LBDATA END\]/gi },
        inlay: { open: '{{inlay::', close: '}}', label: '삽화 호출', re: /\{\{inlay::([^{}\r\n]+)\}\}/gi }
    });
    const SOURCE_CONTROL_HINTS = Object.freeze({
        img: '이미지',
        image: '이미지',
        'lb-xnai': 'LightBoard 삽화',
        'lb-lazy': 'LightBoard 지연 표식',
        'lb-stage': 'LightBoard 무대 표식',
        'lb-stage-marker': 'LightBoard 무대 표식',
        thoughts: '생각 블록',
        statusdata: 'Leave 상태창',
        'sot-memo': '메모 블록'
    });
    const escSourceRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const defaultSourceRules = () => ({
        version: 1,
        ignoredTags: ['analysis', 'chainofthought', 'details', 'image', 'img', 'lb-lazy', 'lb-stage', 'lb-stage-marker', 'lb-xnai', 'ooc', 'reasoning', 'sot-memo', 'statusdata', 'think', 'thinking', 'thought', 'thoughts'],
        unwrapTags: [],
        sourceTags: [],
        controls: ['html-comment', 'lbdata']
    });
    const inferSourceTag = (input) => {
        const v = String(input ?? '').trim();
        if (TAG_NAME_RE.test(v)) return v.toLowerCase();
        const tag = /^<([a-z][a-z0-9:_-]{0,63})(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*?>/i.exec(v);
        if (tag) {
            const rest = v.slice(tag[0].length);
            if (!rest.trim() || new RegExp(`</${escSourceRegex(tag[1])}\\s*>$`, 'i').test(rest)) return tag[1].toLowerCase();
        }
        throw new Error('태그 이름 또는 짝이 맞는 XML 예시를 입력하세요. 태그가 아닌 표식은 ‘시작·끝 표식’을 켜 주세요.');
    };
    const normalizeSourceEntries = (input, key) => {
        const items = typeof input === 'string' ? input.split(/\r?\n/) : (input ?? []);
        if (!Array.isArray(items) || items.length > 128) throw new Error('SOURCE_RULES_INVALID: 규칙은 각 최대 128개입니다.');
        const out = [];
        for (const item of items) {
            if (typeof item === 'string') {
                const name = item.trim().replace(/^[<\s/]+|[>\s/]+$/g, '').toLowerCase();
                if (!name) continue;
                if (!TAG_NAME_RE.test(name)) throw new Error('SOURCE_IGNORE_TAGS_INVALID: 꺾쇠 없이 태그 이름만 입력하세요.');
                out.push(name);
                continue;
            }
            if (!item || typeof item.open !== 'string' || typeof item.close !== 'string') throw new Error('SOURCE_DELIMITER_INVALID');
            const { open, close } = item;
            if (!open.trim() || (close !== '' && !close.trim()) || open.length > 256 || close.length > 256 || open === close || (key === 'sourceTags' && !close.trim())) {
                throw new Error('SOURCE_DELIMITER_INVALID: 여는 표식과 서로 다른 닫는 표식을 입력하세요. 단일 표식은 원문 선택에 사용할 수 없습니다.');
            }
            const tag = /^<([a-z][a-z0-9:_-]*)>$/i.exec(open);
            if (tag && close.toLowerCase() === `</${tag[1].toLowerCase()}>`) out.push(tag[1].toLowerCase());
            else out.push({ open, close });
        }
        return [...new Map(out.map(x => [JSON.stringify(x), x])).values()];
    };
    const normalizeSourceRules = (input) => {
        if (!input || typeof input !== 'object' || Array.isArray(input) || (input.version != null && input.version !== 1) || (input.controls != null && !Array.isArray(input.controls))) {
            throw new Error('SOURCE_RULES_INVALID');
        }
        const rawIgnored = typeof input.ignoredTags === 'string' ? input.ignoredTags.split(/\r?\n/) : (input.ignoredTags ?? []);
        if (!Array.isArray(rawIgnored)) throw new Error('SOURCE_RULES_INVALID');
        const special = rawIgnored.map(String).map(x => x.trim()).filter(x => x.startsWith('@')).map(x => x.slice(1));
        const res = {
            version: 1,
            ignoredTags: normalizeSourceEntries(rawIgnored.filter(x => typeof x !== 'string' || !x.trim().startsWith('@')), 'ignoredTags'),
            unwrapTags: normalizeSourceEntries(input.unwrapTags ?? [], 'unwrapTags'),
            sourceTags: normalizeSourceEntries(input.sourceTags ?? [], 'sourceTags'),
            controls: [...new Set([...(input.controls ?? []), ...special])].sort()
        };
        if (res.controls.some(x => !SOURCE_CONTROL_FORMS[x])) throw new Error('SOURCE_RULES_CONTROL_INVALID');
        const all = [...res.ignoredTags, ...res.unwrapTags, ...res.sourceTags];
        if (new Set(all.map(x => JSON.stringify(x))).size !== all.length) {
            throw new Error('SOURCE_RULES_CONFLICT: 같은 태그를 여러 규칙에 지정할 수 없습니다.');
        }
        const markers = new Set();
        for (const entry of all) {
            const f = typeof entry === 'string' ? { open: `<${entry}>`, close: `</${entry}>` } : entry;
            for (const mk of [f.open, f.close].filter(Boolean)) {
                if (markers.has(mk)) throw new Error('SOURCE_RULES_CONFLICT: 같은 여는/닫는 표식을 여러 규칙에 사용할 수 없습니다.');
                markers.add(mk);
            }
            if (typeof entry === 'object') {
                for (const ctrl of res.controls) {
                    const cf = SOURCE_CONTROL_FORMS[ctrl];
                    if (entry.open === cf.open && entry.close === cf.close) throw new Error('SOURCE_RULES_CONFLICT: 같은 기본 규칙이 이미 등록되어 있습니다.');
                }
            }
        }
        return res;
    };
    const foldRangeTok = (stack, ranges, tok, key, isSelf) => {
        if (tok.close) {
            const open = stack.pop();
            if (!open || open[key] !== tok[key]) { stack.length = 0; return true; }
            if (!stack.length) ranges.push({ start: open.start, end: tok.end, innerStart: open.end, innerEnd: tok.start });
        } else if (isSelf) {
            if (!stack.length) ranges.push({ start: tok.start, end: tok.end, innerStart: tok.end, innerEnd: tok.end });
        } else {
            stack.push(tok);
        }
        return false;
    };
    const sourceTagRanges = (body, names) => {
        const wanted = new Set(names);
        const stack = [];
        const ranges = [];
        const tokens = [];
        let invalid = false;
        let m;
        const re = new RegExp(HTML_TAG_RE_SRC, 'gi');
        while ((m = re.exec(body))) {
            const name = m[2]?.toLowerCase();
            if (!name || !wanted.has(name)) continue;
            const tok = { start: m.index, end: re.lastIndex, name, close: Boolean(m[1]), self: /\/\s*>$/.test(m[0]) };
            tokens.push(tok);
            if (foldRangeTok(stack, ranges, tok, 'name', tok.self || (name === 'img' && !/<\/img\s*>/i.test(body.slice(tok.end))))) invalid = true;
        }
        return { ranges, tokens, invalid: invalid || stack.length > 0 };
    };
    const literalRanges = (body, rules) => {
        const types = rules.filter(x => x && typeof x === 'object');
        const stack = [];
        const ranges = [];
        const tokens = [];
        let pos = 0;
        let invalid = false;
        const markers = types.flatMap((r, id) => [{ text: r.open, id, close: false }, ...(r.close ? [{ text: r.close, id, close: true }] : [])]);
        while (pos < body.length && markers.length) {
            let next = null;
            for (const mk of markers) {
                const start = body.indexOf(mk.text, pos);
                if (start < 0) continue;
                if (!next || start < next.start || (start === next.start && mk.text.length > next.text.length)) {
                    next = { ...mk, start, end: start + mk.text.length };
                }
            }
            if (!next) break;
            pos = next.end;
            tokens.push(next);
            if (foldRangeTok(stack, ranges, next, 'id', !types[next.id].close)) invalid = true;
        }
        return { ranges, tokens, invalid: invalid || stack.length > 0 };
    };
    const sourceRanges = (body, entries) => {
        const tags = sourceTagRanges(body, entries.filter(x => typeof x === 'string'));
        const lit = literalRanges(body, entries);
        return {
            ranges: [...tags.ranges, ...lit.ranges].sort((a, b) => a.start - b.start),
            tokens: [...tags.tokens, ...lit.tokens],
            invalid: tags.invalid || lit.invalid
        };
    };
    const eraseSourceRanges = (body, ranges) => {
        const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end);
        const parts = [];
        let pos = 0;
        for (const r of sorted) {
            if (r.start > pos) parts.push(body.slice(pos, r.start));
            pos = Math.max(pos, r.end);
        }
        parts.push(body.slice(pos));
        return parts.join('');
    };
    const projectSourceRules = (value, rawRules) => {
        const rules = normalizeSourceRules(rawRules || defaultSourceRules());
        let body = String(value ?? '');
        const warnings = [];
        if (rules.sourceTags.length) {
            const parsed = sourceRanges(body, rules.sourceTags);
            if (parsed.tokens.length) {
                const r = parsed.ranges[0];
                if (parsed.invalid || parsed.ranges.length !== 1 || parsed.tokens.length !== 2 || !body.slice(r?.innerStart, r?.innerEnd).trim()) {
                    return { text: String(value ?? ''), warnings: ['원문 영역이 비어 있거나 불완전·중복되어 전체 본문을 사용합니다.'] };
                }
                body = body.slice(r.innerStart, r.innerEnd);
            }
        }
        const collect = (list, prop, allowPartialRanges = false) => {
            let inv = false;
            const out = [];
            for (const entry of list) {
                const part = sourceRanges(body, [entry]);
                if (part.invalid) inv = true;
                if (!part.invalid || allowPartialRanges) out.push(...part[prop]);
            }
            return [out, inv];
        };
        const [dropRanges, dropInvalid] = collect(rules.ignoredTags, 'ranges', true);
        if (dropInvalid) warnings.push('닫히지 않거나 짝이 맞지 않는 제외 태그는 보존합니다.');
        if (dropRanges.length) {
            const keptSpans = [];
            const filtered = dropRanges.filter((r) => {
                const opening = body.slice(r.start, r.innerStart);
                if (/^<lb-xnai\b/i.test(opening)) {
                    const rest = body.slice(r.innerStart, r.innerEnd).replace(SOURCE_CONTROL_FORMS.inlay.re, '').trim();
                    if (rest) {
                        keptSpans.push({ start: r.start, end: r.end, text: rest });
                        return false;
                    }
                }
                return true;
            });
            if (keptSpans.length) {
                // Replace non-empty <lb-xnai> with its non-illustration text while stripping empty ones.
                const sorted = [...filtered.map(r => ({ ...r, text: '' })), ...keptSpans].sort((a, b) => a.start - b.start || b.end - a.end);
                const parts = [];
                let pos = 0;
                for (const r of sorted) {
                    if (r.start > pos) parts.push(body.slice(pos, r.start));
                    if (r.text) parts.push(r.text);
                    pos = Math.max(pos, r.end);
                }
                parts.push(body.slice(pos));
                body = parts.join('');
            } else {
                body = eraseSourceRanges(body, filtered);
            }
        }
        const [unwrapTokens, unwrapInvalid] = collect(rules.unwrapTags, 'tokens', false);
        if (unwrapInvalid) warnings.push('닫히지 않거나 짝이 맞지 않는 제거 표식은 보존합니다.');
        if (unwrapTokens.length) body = eraseSourceRanges(body, unwrapTokens);
        for (const ctrl of rules.controls) {
            if (SOURCE_CONTROL_FORMS[ctrl]) body = body.replace(SOURCE_CONTROL_FORMS[ctrl].re, '');
        }
        return { text: body, warnings };
    };
    const resolveEffectiveSourceRules = (input) => {
        if (Array.isArray(input)) {
            const cleaned = input.map(s => String(s ?? '').trim().replace(/^[<\s/]+|[>\s/]+$/g, '').toLowerCase()).filter(s => TAG_NAME_RE.test(s));
            try { return normalizeSourceRules({ version: 1, ignoredTags: cleaned, unwrapTags: [], sourceTags: [], controls: ['html-comment', 'lbdata'] }); } catch (_) {}
        }
        if (input && typeof input === 'object' && !Array.isArray(input)) {
            if (input.sourceRules && typeof input.sourceRules === 'object') {
                try { return normalizeSourceRules(input.sourceRules); } catch (_) {}
            }
            if (input.version != null || Array.isArray(input.ignoredTags) || Array.isArray(input.unwrapTags) || Array.isArray(input.sourceTags)) {
                try { return normalizeSourceRules(input); } catch (_) {}
            }
            const def = defaultSourceRules();
            const custom = Array.isArray(input.sourceIgnoreTags) ? input.sourceIgnoreTags : [];
            try { return normalizeSourceRules({ ...def, ignoredTags: [...def.ignoredTags, ...custom] }); } catch (_) {}
        }
        return defaultSourceRules();
    };
    const scanChatSourceTags = (texts = [], rules = null) => {
        const r = normalizeSourceRules(rules || defaultSourceRules());
        const found = new Map();
        const clip = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        const note = (name, kind, ex) => {
            const row = found.get(name) || { name, kind, count: 0, messages: 0, example: '' };
            row.count += 1;
            if (!row.example && ex) row.example = ex;
            found.set(name, row);
        };
        const stripPkt = (txt) => String(txt ?? '').replace(/```(?:[a-z0-9_-]+)?\s*\r?\n?\s*<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)\s*\r?\n?```|<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)/gi, '');
        for (const raw of (Array.isArray(texts) ? texts : []).slice(0, 40)) {
            const body = stripPkt(raw);
            const seen = new Set();
            const re = new RegExp(HTML_TAG_RE_SRC, 'gi');
            let m;
            while ((m = re.exec(body))) {
                if (m[1] || !m[2]) continue;
                const name = m[2].toLowerCase();
                const cl = new RegExp(`</${escSourceRegex(name)}\\s*>`, 'i').exec(body.slice(re.lastIndex));
                const inner = /\/\s*>$/.test(m[0]) || !cl ? '' : body.slice(re.lastIndex, re.lastIndex + cl.index);
                note(name, 'tag', clip(inner) || clip(m[0]));
                seen.add(name);
            }
            for (const [ctrl, cf] of Object.entries(SOURCE_CONTROL_FORMS)) {
                for (const hit of body.matchAll(cf.re)) {
                    note(`@${ctrl}`, 'control', clip(hit[1]) || clip(hit[0]));
                    seen.add(`@${ctrl}`);
                }
            }
            for (const k of seen) found.get(k).messages += 1;
        }
        const actionOf = (k, kind) => {
            if (kind === 'control') return r.controls.includes(k.slice(1)) ? 'ignoredTags' : '';
            for (const act of ['sourceTags', 'ignoredTags', 'unwrapTags']) {
                if (r[act].includes(k)) return act;
            }
            return '';
        };
        return [...found.values()].map(x => ({
            ...x,
            action: actionOf(x.name, x.kind),
            hint: SOURCE_CONTROL_HINTS[x.name] || SOURCE_CONTROL_FORMS[x.name.slice(1)]?.label || ''
        })).sort((a, b) => b.messages - a.messages || b.count - a.count);
    };
    const draftToSourceRules = (rows = []) => {
        const draft = { version: 1, ignoredTags: [], unwrapTags: [], sourceTags: [], controls: [] };
        for (const r of (rows || [])) {
            const empty = r.custom ? !String(r.open || '').trim() && !String(r.close || '').trim() : !String(r.value || '').trim();
            if (empty) continue;
            const key = r.action || 'ignoredTags';
            if (r.custom) {
                const cf = r.control && SOURCE_CONTROL_FORMS[r.control];
                if (cf && key === 'ignoredTags' && r.open === cf.open && r.close === cf.close) draft.controls.push(r.control);
                else draft[key].push({ open: r.open, close: r.close });
            } else {
                draft[key].push(inferSourceTag(r.value));
            }
        }
        return normalizeSourceRules(draft);
    };
    const EXT_PLUGIN_NAME_RE = /^[a-z0-9_.-]{2,80}$/i;
    const normalizeCustomIpcAllow = (raw) => {
        const list = Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/);
        const builtin = new Set([LIBRA_CORE_PLUGIN_NAME, ...LIBRA_IPC_ALLOWED_PLUGINS]);
        const out = [];
        const seen = new Set();
        for (const entry of list) {
            const name = String(entry ?? '').trim();
            if (!name || builtin.has(name) || !EXT_PLUGIN_NAME_RE.test(name) || seen.has(name)) continue;
            seen.add(name);
            out.push(name);
            if (out.length >= 64) break;
        }
        return out;
    };
    const normalizeCustomRegistries = (raw) => {
        const list = Array.isArray(raw) ? raw : String(raw || '').split(/[\r\n,]+/);
        const out = [];
        const seen = new Set();
        for (const entry of list) {
            const url = String(entry ?? '').trim();
            if (!url || url === LIBRA_REGISTRY_URL || !/^https?:\/\/\S+$/i.test(url) || seen.has(url)) continue;
            seen.add(url);
            out.push(url);
            if (out.length >= 16) break;
        }
        return out;
    };
    const normalizeSourceIgnoreTags = (raw) => {
        if (raw === undefined || raw === null) return [...DEFAULT_SOURCE_IGNORE_TAGS];
        const parts = Array.isArray(raw) ? raw : String(raw).split(/[\r\n,]+/);
        const out = [];
        const seen = new Set();
        for (const entry of parts) {
            const cleaned = String(entry ?? '')
                .trim()
                .replace(/^[<\s/]+|[>\s/]+$/g, '')
                .toLowerCase();
            if (!cleaned || !SOURCE_IGNORE_TAG_NAME_RE.test(cleaned) || seen.has(cleaned)) continue;
            seen.add(cleaned);
            out.push(cleaned);
            if (out.length >= 32) break;
        }
        return out;
    };

    const DEFAULT_LLM_PROFILE = () => ({
        provider: 'openai', url: '', key: '', model: 'gpt-4o-mini', temp: 0.3, timeout: 30000,
        reasoningPreset: 'auto', reasoningEffort: 'none', reasoningBudgetTokens: 0,
        maxCompletionTokens: 16000, glmThinkingType: 'enabled',
        risuMode: 'otherAx', risuCustomMode: '', risuStaticModel: '', allowPlugins: false
    });
    const DEFAULT_CORE_CONFIG = () => ({
        masterEnabled: true,
        debug: false,
        useLLM: true,
        llm: DEFAULT_LLM_PROFILE(),
        auxLlm: { ...DEFAULT_LLM_PROFILE(), enabled: false, temp: 0.2, maxCompletionTokens: 12000 },
        embed: { provider: 'openai', url: '', key: '', model: 'text-embedding-3-small', timeout: 30000 },
        memory: {
            enabled: true,
            recallBudgetChars: 4500,
            excludeRecentTurns: 4,
            autoSummarize: true,
            maxTurnsPerSync: 3,
            episodeIntervalTurns: 16,
            episodeExcludeRecent: 4,
            autoEmbed: true,
            sourceIgnoreTags: [...DEFAULT_SOURCE_IGNORE_TAGS],
            sourceRules: null,
            useCharRegex: true,
            useModuleRegex: true,
            packetMode: 'llm',
            packetLang: 'source',
            splitMemoryInjection: true,
            maxItemsPerAxis: 3,
            contextTurns: 4,
            maxExcerptChars: 900,
            resumEnabled: true,
            resumMaxRecall: 2,
            resumInputMode: 'packet',
            cleanContextPackets: true,
            cleanLegacyHayakuPackets: false,
            postPruneStaleHooks: true,
            postIsolateSceneEntities: true,
            postReconcileFooter: true,
            storyAnchorDate: '',
            storyCalendar: '',
            oocAutoSilence: true,
            oocMode: false,
            contextCutterEnabled: true,
            contextCutterMaxTokens: 40000,
            contextCutterTrimPercent: 30,
            contextCutterPreserveMessages: 6,
            contextCutterOnlyMemorized: true,
            contextCutterCacheTtlSec: 300
        },
        extensions: {
            promptBudgetTokens: 4500,
            hookTimeoutMs: 1500,
            disabled: {},
            customIpcAllow: [],
            customRegistries: []
        },
        setup: {
            completed: false,
            completedAt: 0,
            step: '',
            selected: [],
            pendingInstall: []
        }
    });

    const clampNumber = (value, min, max, fallback) => {
        const n = Number(value);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
    };
    const normalizeLlmProfile = (raw = {}, base = DEFAULT_LLM_PROFILE()) => {
        const rawRisuMode = String(raw?.risuMode ?? base.risuMode ?? 'otherAx').trim() || 'otherAx';
        return {
            provider: String(raw?.provider ?? base.provider ?? 'openai').trim() || 'openai',
            url: String(raw?.url ?? base.url ?? '').trim(),
            key: String(raw?.key ?? base.key ?? '').trim(),
            model: String(raw?.model ?? base.model ?? '').trim(),
            temp: clampNumber(raw?.temp, 0, 2, base.temp),
            timeout: clampNumber(raw?.timeout, 1000, 600000, base.timeout),
            reasoningPreset: String(raw?.reasoningPreset ?? base.reasoningPreset ?? 'auto').trim() || 'auto',
            reasoningEffort: String(raw?.reasoningEffort ?? base.reasoningEffort ?? 'none').trim() || 'none',
            reasoningBudgetTokens: clampNumber(raw?.reasoningBudgetTokens, 0, 200000, base.reasoningBudgetTokens),
            maxCompletionTokens: clampNumber(raw?.maxCompletionTokens, 16, 1000000, base.maxCompletionTokens),
            glmThinkingType: String(raw?.glmThinkingType ?? base.glmThinkingType ?? 'enabled').trim() || 'enabled',
            risuMode: RISU_LLM_MODES.includes(rawRisuMode) ? rawRisuMode : 'otherAx',
            risuCustomMode: String(raw?.risuCustomMode ?? base.risuCustomMode ?? '').trim(),
            risuStaticModel: String(raw?.risuStaticModel ?? base.risuStaticModel ?? '').trim(),
            allowPlugins: raw?.allowPlugins === undefined
                ? Boolean(base.allowPlugins)
                : (raw?.allowPlugins === true || raw?.allowPlugins === 1 || raw?.allowPlugins === '1' || raw?.allowPlugins === 'true')
        };
    };
    const normalizeCoreConfig = (raw = {}) => {
        const base = DEFAULT_CORE_CONFIG();
        const src = raw && typeof raw === 'object' ? raw : {};
        const memory = { ...base.memory, ...(src.memory && typeof src.memory === 'object' ? src.memory : {}) };
        const extensions = { ...base.extensions, ...(src.extensions && typeof src.extensions === 'object' ? src.extensions : {}) };
        const setup = { ...base.setup, ...(src.setup && typeof src.setup === 'object' ? src.setup : {}) };
        const auxBase = base.auxLlm;
        return {
            masterEnabled: src.masterEnabled !== false,
            debug: src.debug === true,
            useLLM: true,
            llm: normalizeLlmProfile(src.llm, base.llm),
            auxLlm: {
                ...normalizeLlmProfile(src.auxLlm, auxBase),
                enabled: src.auxLlm?.enabled === true
            },
            embed: {
                provider: String(src.embed?.provider ?? base.embed.provider).trim() || 'openai',
                url: String(src.embed?.url ?? '').trim(),
                key: String(src.embed?.key ?? '').trim(),
                model: String(src.embed?.model ?? base.embed.model).trim(),
                timeout: clampNumber(src.embed?.timeout, 1000, 600000, base.embed.timeout)
            },
            memory: {
                enabled: memory.enabled !== false,
                recallBudgetChars: clampNumber(memory.recallBudgetChars, 800, 40000, base.memory.recallBudgetChars),
                excludeRecentTurns: clampNumber(memory.excludeRecentTurns, 0, 40, base.memory.excludeRecentTurns),
                autoSummarize: memory.autoSummarize !== false,
                maxTurnsPerSync: clampNumber(memory.maxTurnsPerSync, 1, 20, base.memory.maxTurnsPerSync),
                episodeIntervalTurns: clampNumber(memory.episodeIntervalTurns, 2, 120, base.memory.episodeIntervalTurns),
                episodeExcludeRecent: clampNumber(memory.episodeExcludeRecent, 0, 40, base.memory.episodeExcludeRecent),
                autoEmbed: memory.autoEmbed !== false,
                sourceIgnoreTags: normalizeSourceIgnoreTags(src.memory?.sourceIgnoreTags),
                sourceRules: (() => {
                    if (!memory.sourceRules || typeof memory.sourceRules !== 'object') return null;
                    try { return normalizeSourceRules(memory.sourceRules); } catch (_) { return null; }
                })(),
                useCharRegex: memory.useCharRegex !== false,
                useModuleRegex: memory.useModuleRegex !== false,
                packetMode: ['llm', 'inline'].includes(String(memory.packetMode || '').trim()) ? String(memory.packetMode).trim() : base.memory.packetMode,
                packetLang: ['source', 'ko', 'en', 'ja', 'zh'].includes(String(memory.packetLang || '').trim()) ? String(memory.packetLang).trim() : base.memory.packetLang,
                splitMemoryInjection: memory.splitMemoryInjection !== false,
                maxItemsPerAxis: clampNumber(memory.maxItemsPerAxis, 1, 12, base.memory.maxItemsPerAxis),
                contextTurns: clampNumber(memory.contextTurns, 1, 12, base.memory.contextTurns),
                maxExcerptChars: clampNumber(memory.maxExcerptChars, 240, 3000, base.memory.maxExcerptChars),
                resumEnabled: memory.resumEnabled !== false,
                resumMaxRecall: clampNumber(memory.resumMaxRecall, 1, 6, base.memory.resumMaxRecall),
                resumInputMode: ['packet', 'raw'].includes(String(memory.resumInputMode || '').trim()) ? String(memory.resumInputMode).trim() : base.memory.resumInputMode,
                cleanContextPackets: memory.cleanContextPackets !== false,
                cleanLegacyHayakuPackets: memory.cleanLegacyHayakuPackets === true,
                postPruneStaleHooks: memory.postPruneStaleHooks !== false,
                postIsolateSceneEntities: memory.postIsolateSceneEntities !== false,
                postReconcileFooter: memory.postReconcileFooter !== false,
                storyAnchorDate: String(memory.storyAnchorDate || '').trim().slice(0, 32),
                storyCalendar: String(memory.storyCalendar || '').trim().slice(0, 200),
                oocAutoSilence: memory.oocAutoSilence !== false,
                oocMode: memory.oocMode === true,
                contextCutterEnabled: memory.contextCutterEnabled !== false,
                contextCutterMaxTokens: clampNumber(memory.contextCutterMaxTokens, 4000, 200000, base.memory.contextCutterMaxTokens),
                contextCutterTrimPercent: clampNumber(memory.contextCutterTrimPercent, 5, 80, base.memory.contextCutterTrimPercent),
                contextCutterPreserveMessages: clampNumber(memory.contextCutterPreserveMessages, 2, 50, base.memory.contextCutterPreserveMessages),
                contextCutterOnlyMemorized: memory.contextCutterOnlyMemorized !== false,
                contextCutterCacheTtlSec: clampNumber(memory.contextCutterCacheTtlSec, 0, 3600, base.memory.contextCutterCacheTtlSec)
            },
            extensions: {
                promptBudgetTokens: clampNumber(extensions.promptBudgetTokens, 0, 40000, base.extensions.promptBudgetTokens),
                hookTimeoutMs: clampNumber(extensions.hookTimeoutMs, 200, 15000, base.extensions.hookTimeoutMs),
                disabled: (extensions.disabled && typeof extensions.disabled === 'object' && !Array.isArray(extensions.disabled))
                    ? Object.fromEntries(Object.entries(extensions.disabled).filter(([, v]) => v === true))
                    : {},
                customIpcAllow: normalizeCustomIpcAllow(extensions.customIpcAllow),
                customRegistries: normalizeCustomRegistries(extensions.customRegistries)
            },
            setup: {
                completed: setup.completed === true,
                completedAt: Number(setup.completedAt || 0) || 0,
                step: String(setup.step || ''),
                selected: Array.isArray(setup.selected) ? setup.selected.map(String).filter(Boolean) : [],
                pendingInstall: Array.isArray(setup.pendingInstall) ? setup.pendingInstall.map(String).filter(Boolean) : []
            }
        };
    };

    // CONFIG is mutated in place so every module that captured the reference sees updates.
    const CORE_CONFIG = normalizeCoreConfig({});
    const applyCoreConfig = (next = {}) => {
        const normalized = normalizeCoreConfig(next);
        for (const key of Object.keys(CORE_CONFIG)) delete CORE_CONFIG[key];
        Object.assign(CORE_CONFIG, normalized);
        return CORE_CONFIG;
    };

    const readStorageJson = async (key) => {
        try {
            const raw = await getLibraApiBridge()?.pluginStorage?.getItem?.(key);
            if (raw == null || raw === '') return null;
            return typeof raw === 'string' ? JSON.parse(raw) : raw;
        } catch (_) {
            return null;
        }
    };
    const writeStorageJson = async (key, value) => {
        try {
            const st = getLibraApiBridge()?.pluginStorage;
            if (!st || typeof st.setItem !== 'function') return false;
            await st.setItem(key, JSON.stringify(value));
            return true;
        } catch (_) {
            return false;
        }
    };

    // One-time migration from the v3 (Narrative Core X) configuration and plugin arguments.
    const migrateLegacyConfig = async () => {
        const legacy = await readStorageJson(LEGACY_CONFIG_STORAGE_KEY);
        const api = getLibraApiBridge();
        const readArg = async (name) => {
            try {
                const v = await api?.getArgument?.(name);
                if (v === undefined || v === null) return undefined;
                if (typeof v === 'string' && v.trim() === '') return undefined;
                return v;
            } catch (_) {
                return undefined;
            }
        };
        const pick = async (legacyValue, argName) => {
            if (legacyValue !== undefined && legacyValue !== null && legacyValue !== '') return legacyValue;
            return readArg(argName);
        };
        const L = legacy && typeof legacy === 'object' ? legacy : {};
        const llm = {
            provider: await pick(L.llm?.provider, 'llm_provider'),
            url: await pick(L.llm?.url, 'llm_url'),
            key: await pick(L.llm?.key, 'llm_key'),
            model: await pick(L.llm?.model, 'llm_model'),
            temp: await pick(L.llm?.temp, 'llm_temp'),
            timeout: await pick(L.llm?.timeout, 'llm_timeout'),
            reasoningPreset: L.llm?.reasoningPreset,
            reasoningEffort: L.llm?.reasoningEffort,
            reasoningBudgetTokens: L.llm?.reasoningBudgetTokens,
            maxCompletionTokens: L.llm?.maxCompletionTokens,
            glmThinkingType: L.llm?.glmThinkingType
        };
        const auxEnabledRaw = await pick(L.auxLlm?.enabled, 'aux_llm_enabled');
        const auxLlm = {
            enabled: auxEnabledRaw === true || auxEnabledRaw === 1 || auxEnabledRaw === '1' || auxEnabledRaw === 'true',
            provider: await pick(L.auxLlm?.provider, 'aux_llm_provider'),
            url: await pick(L.auxLlm?.url, 'aux_llm_url'),
            key: await pick(L.auxLlm?.key, 'aux_llm_key'),
            model: await pick(L.auxLlm?.model, 'aux_llm_model'),
            temp: await pick(L.auxLlm?.temp, 'aux_llm_temp'),
            timeout: await pick(L.auxLlm?.timeout, 'aux_llm_timeout'),
            maxCompletionTokens: L.auxLlm?.maxCompletionTokens
        };
        const embed = {
            provider: await pick(L.embed?.provider, 'embed_provider'),
            url: await pick(L.embed?.url, 'embed_url'),
            key: await pick(L.embed?.key, 'embed_key'),
            model: await pick(L.embed?.model, 'embed_model'),
            timeout: await pick(L.embed?.timeout, 'embed_timeout')
        };
        const debugRaw = await pick(L.debug, 'debug');
        const masterRaw = await pick(L.masterEnabled, 'master_enabled');
        const strip = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));
        const migrated = {
            debug: debugRaw === true || debugRaw === 1 || debugRaw === '1' || debugRaw === 'true',
            masterEnabled: !(masterRaw === false || masterRaw === 0 || masterRaw === '0' || masterRaw === 'false'),
            llm: strip(llm),
            auxLlm: { ...strip(auxLlm), enabled: auxLlm.enabled },
            embed: strip(embed)
        };
        const hadLegacy = Boolean(legacy) || Boolean(String(llm.key || embed.key || '').trim());
        // A user upgrading from v3 already has a working setup: do not force the wizard on them.
        if (hadLegacy) migrated.setup = { completed: true, completedAt: Date.now(), step: 'migrated-from-v3' };
        return { config: migrated, hadLegacy };
    };

    const ConfigStore = {
        async load() {
            const saved = await readStorageJson(CONFIG_STORAGE_KEY);
            if (saved && typeof saved === 'object') {
                applyCoreConfig(saved);
                return { source: 'v4' };
            }
            const { config, hadLegacy } = await migrateLegacyConfig();
            applyCoreConfig(config);
            if (hadLegacy) await this.save();
            return { source: hadLegacy ? 'migrated-v3' : 'defaults' };
        },
        async save() {
            return writeStorageJson(CONFIG_STORAGE_KEY, CORE_CONFIG);
        },
        async update(patch = {}) {
            const merged = safeClone(CORE_CONFIG);
            const deepMerge = (target, src) => {
                for (const [k, v] of Object.entries(src || {})) {
                    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
                        deepMerge(target[k], v);
                    } else {
                        target[k] = v;
                    }
                }
                return target;
            };
            applyCoreConfig(deepMerge(merged, patch));
            await this.save();
            return CORE_CONFIG;
        },
        // Public snapshot without secrets (safe to show in UI or hand to extensions).
        describe() {
            const mask = (key) => (String(key || '').trim() ? '••••' + String(key).trim().slice(-4) : '');
            const pubLlm = (p) => ({
                provider: p.provider,
                model: p.model,
                url: p.url,
                key: mask(p.key),
                risuMode: p.risuMode,
                risuCustomMode: p.risuCustomMode,
                risuStaticModel: p.risuStaticModel,
                allowPlugins: p.allowPlugins
            });
            return {
                masterEnabled: CORE_CONFIG.masterEnabled,
                debug: CORE_CONFIG.debug,
                llm: pubLlm(CORE_CONFIG.llm),
                auxLlm: { enabled: CORE_CONFIG.auxLlm.enabled, ...pubLlm(CORE_CONFIG.auxLlm) },
                embed: { provider: CORE_CONFIG.embed.provider, model: CORE_CONFIG.embed.model, url: CORE_CONFIG.embed.url, key: mask(CORE_CONFIG.embed.key) },
                memory: { ...CORE_CONFIG.memory },
                extensions: { ...CORE_CONFIG.extensions, disabled: { ...CORE_CONFIG.extensions.disabled } },
                setup: { ...CORE_CONFIG.setup }
            };
        }
    };

    // Legacy lorebook helpers retained only for the one-time read-only `lmai_memory` migration.
    const LEGACY_META_PATTERN = /\[META:(\{[^}]+\})\]/;
    const MemoryEngine = {
        CONFIG: CORE_CONFIG,
        META_PATTERN: LEGACY_META_PATTERN,
        parseMeta: (raw) => {
            try {
                const m = String(raw || '').match(LEGACY_META_PATTERN);
                return m ? (JSON.parse(m[1]) || {}) : {};
            } catch (_) {
                return {};
            }
        },
        getLorebook: (char, chat) => {
            const entries = Array.isArray(chat?.localLore)
                ? chat.localLore
                : (Array.isArray(char?.lorebook) ? char.lorebook : []);
            return entries.some(LibraLoreConsolidator.isContainer) ? LibraLoreConsolidator.unpack(entries) : entries;
        },
        get EmbeddingEngine() {
            return EmbeddingService;
        },
        getCurrentTurn: () => MemoryState.currentTurn,
        setTurn: (turn) => { MemoryState.currentTurn = Math.max(0, Number(turn) || 0); }
    };

    // ── Activity log (replaces the v3 activity dashboard; feeds the GUI "최근 활동" panel) ──
    const ActivityLog = (() => {
        const MAX = 80;
        const entries = [];
        const listeners = new Set();
        const push = (kind, label, detail = {}) => {
            const entry = { at: Date.now(), kind: String(kind || 'info'), label: String(label || '').slice(0, 240), detail };
            entries.push(entry);
            if (entries.length > MAX) entries.splice(0, entries.length - MAX);
            listeners.forEach((fn) => { try { fn(entry); } catch (_) {} });
            return entry;
        };
        return {
            push,
            list: (limit = 30) => entries.slice(-Math.max(1, limit)).reverse(),
            subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
            clear: () => { entries.length = 0; },
            recordLLM: (info = {}) => push('llm', info?.label || 'LLM 호출', info),
            recordEmbedding: (info = {}) => push('embed', info?.label || '임베딩', info),
            setStage: (label) => push('stage', label),
            fail: (label) => push('error', label),
            complete: (label) => push('ok', label)
        };
    })();
    const getActivityDashboardAPI = () => ActivityLog;
    const ReliabilityGate = {
        reportFailure: (domain, message) => { ActivityLog.push('error', `[${domain}] ${String(message || '').slice(0, 200)}`); },
        clearFailures: () => {},
        handleFailures: () => ({ ok: true })
    };
    // The v3 LLM call governor belonged to the narrative planner; the core never throttles extension calls.
    const NarrativeCacheKeeper = { approveLlmCall: () => ({ approved: true }) };


    // ══════════════════════════════════════════════════════════════
    // [AI] Providers, tokenizer & LLM router (from v3)
    // ══════════════════════════════════════════════════════════════

    class LRUCache {
        constructor(maxSize = 1000) {
            this.cache = new Map();
            this.maxSize = maxSize;
            this.hits = 0;
            this.misses = 0;
        }

        get(k) {
            if (!this.cache.has(k)) { this.misses++; return undefined; }
            this.hits++;
            const v = this.cache.get(k);
            this.cache.delete(k);
            this.cache.set(k, v);
            return v;
        }

        peek(k) { return this.cache.get(k); }

        set(k, v) {
            if (this.cache.has(k)) this.cache.delete(k);
            if (this.cache.size >= this.maxSize) {
                this.cache.delete(this.cache.keys().next().value);
            }
            this.cache.set(k, v);
        }

        has(k) { return this.cache.has(k); }
        delete(k) { return this.cache.delete(k); }
        clear() { this.cache.clear(); this.hits = 0; this.misses = 0; }
        get stats() {
            const total = this.hits + this.misses;
            return {
                size: this.cache.size,
                hits: this.hits,
                misses: this.misses,
                requests: total,
                hitRate: total > 0 ? +(this.hits / total).toFixed(3) : 0
            };
        }
    }

    // ══════════════════════════════════════════════════════════════
    // [API] Concurrency Gate, RisuAI Aux Bridge & Providers
    // ══════════════════════════════════════════════════════════════
    const ProviderConcurrencyGate = (() => {
        const lanes = new Map();
        const DEFAULT_LIMIT = 3;
        const getLane = (key = 'default') => {
            const k = String(key || 'default').trim() || 'default';
            if (!lanes.has(k)) {
                lanes.set(k, { key: k, inFlight: 0, limit: DEFAULT_LIMIT, maxLimit: DEFAULT_LIMIT, successStreak: 0, blockedUntil: 0, queue: [] });
            }
            return lanes.get(k);
        };
        const parseResetMs = (headers) => {
            if (!headers || typeof headers.get !== 'function') return 0;
            const retryAfter = headers.get('retry-after') || headers.get('Retry-After');
            if (retryAfter) {
                const sec = Number(retryAfter);
                if (Number.isFinite(sec) && sec > 0) return Math.min(30000, sec * 1000);
                const parsedDate = Date.parse(retryAfter);
                if (Number.isFinite(parsedDate)) return Math.max(0, Math.min(30000, parsedDate - Date.now()));
            }
            const remaining = headers.get('x-ratelimit-remaining-requests') ?? headers.get('anthropic-ratelimit-requests-remaining');
            const resetHdr = headers.get('x-ratelimit-reset-requests') || headers.get('anthropic-ratelimit-requests-reset');
            if (remaining !== null && Number(remaining) === 0 && resetHdr) {
                const sec = Number(String(resetHdr).replace(/s$/i, ''));
                if (Number.isFinite(sec) && sec > 0) return Math.min(30000, sec * 1000);
            }
            return 0;
        };
        const acquire = async (routeKey = 'default', maxWaitMs = 20000) => {
            const lane = getLane(routeKey);
            const now = Date.now();
            if (lane.blockedUntil > now) {
                const delay = Math.min(maxWaitMs, lane.blockedUntil - now);
                if (delay > 0) await new Promise(r => setTimeout(r, delay));
            }
            if (lane.inFlight < lane.limit) {
                lane.inFlight += 1;
                return () => release(lane);
            }
            await new Promise((resolve) => {
                const timer = setTimeout(() => resolve(), maxWaitMs);
                lane.queue.push(() => { clearTimeout(timer); resolve(); });
            });
            lane.inFlight += 1;
            return () => release(lane);
        };
        const release = (lane) => {
            lane.inFlight = Math.max(0, lane.inFlight - 1);
            while (lane.inFlight < lane.limit && lane.queue.length > 0) {
                const next = lane.queue.shift();
                next?.();
                break;
            }
        };
        const reportSuccess = (routeKey = 'default', headers = null) => {
            const lane = getLane(routeKey);
            const resetMs = parseResetMs(headers);
            if (resetMs > 0) lane.blockedUntil = Math.max(lane.blockedUntil, Date.now() + resetMs);
            lane.successStreak += 1;
            if (lane.limit < lane.maxLimit && lane.successStreak >= 8) {
                lane.limit += 1;
                lane.successStreak = 0;
            }
        };
        const reportRateLimit = (routeKey = 'default', status = 429, headers = null) => {
            const lane = getLane(routeKey);
            lane.successStreak = 0;
            if (Number(status) === 429 || Number(status) === 529) {
                lane.limit = Math.max(1, Math.floor(lane.limit / 2));
            }
            const resetMs = parseResetMs(headers) || 1200;
            lane.blockedUntil = Math.max(lane.blockedUntil, Date.now() + resetMs);
            return resetMs;
        };
        const getSnapshot = () => {
            const out = {};
            for (const [k, v] of lanes.entries()) {
                out[k] = { inFlight: v.inFlight, limit: v.limit, blockedUntil: v.blockedUntil, queued: v.queue.length };
            }
            return out;
        };
        return Object.freeze({ acquire, reportSuccess, reportRateLimit, parseResetMs, getSnapshot });
    })();

    const resolveProviderOutputBudget = (requestedTokens = 1000, thinkingBudget = 0, configuredMax = 0) => {
        const base = Math.max(1, parseInt(configuredMax || requestedTokens, 10) || parseInt(requestedTokens, 10) || 1000);
        const minVisible = Math.max(128, Math.ceil(base * 0.35));
        const think = Math.max(0, parseInt(thinkingBudget, 10) || 0);
        return think > 0 ? Math.max(base, think + minVisible) : base;
    };
    const stripGemini3DeprecatedRequestFields = (body = null, model = '') => {
        if (!body || typeof body !== 'object') return body;
        if (/gemini-3/i.test(String(model || '')) && body.generationConfig && typeof body.generationConfig === 'object') {
            if (body.generationConfig.thinkingConfig && Object.prototype.hasOwnProperty.call(body.generationConfig.thinkingConfig, 'thinkingBudget')) {
                delete body.generationConfig.thinkingConfig.thinkingBudget;
            }
        }
        return body;
    };
    const resolveRisuRunLlmApi = () => {
        const candidates = [
            getLibraApiBridge(),
            typeof risuai !== 'undefined' ? risuai : null,
            globalThis?.risuai,
            globalThis?.Risuai,
            globalThis?.RisuAI,
            globalThis?.risuApi,
            globalThis?.risuAPI,
            globalThis?.__pluginApis__
        ];
        for (const c of candidates) {
            if (c && typeof c.runLLMModel === 'function') return c;
        }
        return null;
    };
    let risuAuxiliaryCallQueue = Promise.resolve();
    const enqueueRisuAuxiliaryCall = (task) => {
        const run = risuAuxiliaryCallQueue.catch(() => undefined).then(task);
        risuAuxiliaryCallQueue = run.catch(() => undefined);
        return run;
    };
    const inFlightRisuAuxPrompts = new Map();
    const risuAuxPromptKeyOf = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
    const risuAuxRequestMsgText = (msg) => {
        const content = msg?.content ?? msg?.text ?? msg?.data ?? '';
        if (typeof content === 'string') return content;
        if (Array.isArray(content)) return content.map(p => (typeof p === 'string' ? p : String(p?.text ?? p?.content ?? p?.value ?? ''))).join('\n');
        return String(content || '');
    };
    const trackRisuAuxCall = (systemPrompt, userContent) => {
        const key = risuAuxPromptKeyOf(userContent) || risuAuxPromptKeyOf(systemPrompt);
        if (!key) return () => {};
        inFlightRisuAuxPrompts.set(key, (inFlightRisuAuxPrompts.get(key) || 0) + 1);
        return () => {
            const left = (inFlightRisuAuxPrompts.get(key) || 0) - 1;
            if (left > 0) inFlightRisuAuxPrompts.set(key, left);
            else inFlightRisuAuxPrompts.delete(key);
        };
    };
    const isInFlightRisuAuxRequest = (messages = []) => {
        if (!inFlightRisuAuxPrompts.size) return false;
        const list = Array.isArray(messages) ? messages : [];
        return list.slice(-4).some(msg => inFlightRisuAuxPrompts.has(risuAuxPromptKeyOf(risuAuxRequestMsgText(msg))));
    };
    const drainRisuStreamText = async (stream) => {
        const reader = stream.getReader();
        const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
        let text = '';
        while (true) {
            const step = await reader.read();
            if (step?.done) break;
            if (typeof step?.value === 'string') text += step.value;
            else if (step?.value && decoder) text += decoder.decode(step.value, { stream: true });
        }
        if (decoder) text += decoder.decode();
        return text;
    };
    const extractRisuLlmText = async (response) => {
        if (!response) return '';
        if (typeof response === 'string') return Utils.stripLLMThinkingTags(response).trim();
        if (typeof response?.getReader === 'function') {
            return Utils.stripLLMThinkingTags(await drainRisuStreamText(response)).trim();
        }
        if (response.type === 'fail') {
            throw new LIBRAError(
                `RisuAI 보조 모델 호출 실패: ${String(response.result ?? response.error ?? 'host_llm_failed')}`,
                'RISUAI_RUNLLM_FAILED',
                response
            );
        }
        const candidates = [
            response.result,
            response.content,
            response.text,
            response.message?.content,
            response.choices?.[0]?.message?.content,
            Array.isArray(response.candidates?.[0]?.content?.parts)
                ? response.candidates[0].content.parts
                    .filter(p => p && p.thought !== true && typeof p.text === 'string')
                    .map(p => p.text)
                    .filter(Boolean)
                    .join('\n')
                : ''
        ];
        for (const val of candidates) {
            if (typeof val === 'string' && val.trim()) {
                return Utils.stripLLMThinkingTags(val).trim();
            }
            if (typeof val?.getReader === 'function') {
                const drained = Utils.stripLLMThinkingTags(await drainRisuStreamText(val)).trim();
                if (drained) return drained;
            }
        }
        return '';
    };

    class BaseProvider {
        async callLLM(config, systemPrompt, userContent, options) { throw new Error('Not implemented'); }
        async getEmbedding(config, text) { throw new Error('Not implemented'); }
        _shouldUseNonStreaming(options = {}) {
            return options?.forceNonStreaming === true
                || String(options?.streamingMode || '').trim().toLowerCase() === 'nonstream';
        }
        _buildDirectResponseMeta(provider = 'openai', reason = 'forced-nonstream') {
            return {
                provider: String(provider || 'openai').trim().toLowerCase(),
                streamIncomplete: false,
                recoveredByNonStream: false,
                fallbackFailed: false,
                sawDoneMarker: false,
                sawTerminalSignal: false,
                finishReason: '',
                fallbackReason: String(reason || 'forced-nonstream').trim()
            };
        }

        _checkKey(key) {
            if (!key || key.trim() === '') {
                throw new LIBRAError('API Key is missing. Please check your settings.', 'MISSING_KEY');
            }
        }

        _checkUrl(url, kind = 'API URL') {
            if (!url || String(url).trim() === '') {
                throw new LIBRAError(`${kind} is missing. Please check your settings.`, 'MISSING_URL');
            }
        }

        _normalizeUrl(url, suffix) {
            const raw = String(url || '').trim();
            this._checkUrl(raw);
            const normalizedSuffix = String(suffix || '');
            if (!normalizedSuffix) return raw;
            return joinProviderEndpoint(raw, normalizedSuffix);
        }

        _appendApiKey(url, apiKey) {
            const raw = String(url || '').trim();
            if (!apiKey || raw.includes('key=')) return raw;
            return `${raw}${raw.includes('?') ? '&' : '?'}key=${encodeURIComponent(apiKey)}`;
        }

        _extractTextParts(content, preserveWhitespace = false) {
            const parts = Array.isArray(content?.parts) ? content.parts : [];
            const texts = parts
                .filter(part => part && !part.thought && typeof part.text === 'string')
                .map(part => preserveWhitespace ? part.text : String(part.text).trim())
                .filter(txt => preserveWhitespace ? txt.length > 0 : Boolean(txt));
            return texts.join(preserveWhitespace ? '' : '\n\n');
        }

        _extractOpenAIResponsesEventText(payload, preserveWhitespace = false) {
            if (!payload || typeof payload !== 'object') return '';
            const eventType = String(payload?.type || '').trim().toLowerCase();
            if (!eventType) return '';
            if (typeof payload?.delta === 'string' && /output_text|message|text/.test(eventType)) {
                return preserveWhitespace ? payload.delta : String(payload.delta || '').trim();
            }
            if (typeof payload?.text === 'string' && /output_text|message|text/.test(eventType)) {
                return preserveWhitespace ? payload.text : String(payload.text || '').trim();
            }
            if (payload?.item && typeof payload.item === 'object') {
                return this._extractOpenAITextContent(payload.item?.content, preserveWhitespace)
                    || this._extractOpenAITextContent(payload.item?.text, preserveWhitespace)
                    || this._extractOpenAITextContent(payload.item?.output_text, preserveWhitespace)
                    || '';
            }
            return '';
        }

        _extractOpenAITextContent(content, preserveWhitespace = false) {
            const normStr = (s) => (preserveWhitespace ? String(s ?? '') : String(s ?? '').trim());
            if (typeof content === 'string') return normStr(content);
            if (Array.isArray(content)) {
                return content
                    .map((item) => {
                        if (!item) return '';
                        if (typeof item === 'string') return item;
                        if (item?.type === 'thinking' || item?.type === 'reasoning') return '';
                        if (typeof item?.text === 'string') return item.text;
                        if (typeof item?.output_text === 'string') return item.output_text;
                        if (typeof item?.delta === 'string') return item.delta;
                        if (item?.type === 'text' && typeof item?.content === 'string') return item.content;
                        if (item?.type === 'output_text' && typeof item?.text === 'string') return item.text;
                        if (item?.type === 'output_text' && typeof item?.content === 'string') return item.content;
                        if (typeof item?.content === 'string') return item.content;
                        if (item?.content && typeof item?.content === 'object') return this._extractOpenAITextContent(item.content, preserveWhitespace);
                        if (item?.delta && typeof item?.delta === 'object') return this._extractOpenAITextContent(item.delta, preserveWhitespace);
                        return '';
                    })
                    .map(text => normStr(text))
                    .filter(text => preserveWhitespace ? text.length > 0 : Boolean(text))
                    .join(preserveWhitespace ? '' : '\n\n');
            }
            if (content && typeof content === 'object') {
                if (content.type === 'thinking' || content.type === 'reasoning') return '';
                if (typeof content.text === 'string') return normStr(content.text);
                if (typeof content.output_text === 'string') return normStr(content.output_text);
                if (typeof content.content === 'string') return normStr(content.content);
                if (content.content && typeof content.content === 'object') {
                    return this._extractOpenAITextContent(content.content, preserveWhitespace);
                }
                if (content.delta && typeof content.delta === 'object') {
                    return this._extractOpenAITextContent(content.delta, preserveWhitespace);
                }
            }
            return '';
        }

        _extractOpenAIStreamText(payload) {
            if (!payload) return '';
            return String(
                this._extractOpenAIResponsesEventText(payload, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.delta?.content, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.delta?.text, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.delta?.output_text, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.message?.content, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.message?.text, true)
                || this._extractOpenAITextContent(payload?.choices?.[0]?.message?.output_text, true)
                || this._extractOpenAITextContent(payload?.output_text, true)
                || this._extractOpenAITextContent(payload?.response, true)
                || this._extractOpenAITextContent(payload?.text, true)
                || ''
            );
        }

        _extractOpenAIResponsesOutputText(data) {
            const output = Array.isArray(data?.output) ? data.output : [];
            if (output.length === 0) return '';
            return output
                .map(item => {
                    if (!item || typeof item !== 'object') return '';
                    return this._extractOpenAITextContent(item?.content)
                        || this._extractOpenAITextContent(item?.text)
                        || this._extractOpenAITextContent(item?.output_text)
                        || '';
                })
                .map(text => String(text || '').trim())
                .filter(Boolean)
                .join('\n\n');
        }

        _extractOpenAIResponseText(data) {
            const choice = data?.choices?.[0] || null;
            const message = choice?.message || {};
            return String(
                this._extractOpenAITextContent(message?.content)
                || this._extractOpenAITextContent(choice?.text)
                || this._extractOpenAITextContent(message?.text)
                || this._extractOpenAIResponsesOutputText(data)
                || this._extractOpenAITextContent(data?.output_text)
                || this._extractOpenAITextContent(data?.response)
                || ''
            ).trim();
        }

        _extractOllamaResponseText(data) {
            return String(
                data?.message?.content
                ?? data?.response
                ?? ''
            ).trim();
        }

        _normalizeOllamaUsage(data) {
            const usage = data?.usage && typeof data.usage === 'object' ? data.usage : {};
            const input = Number(usage.prompt_tokens ?? data?.prompt_eval_count ?? data?.prompt_eval_tokens ?? 0);
            const output = Number(usage.completion_tokens ?? data?.eval_count ?? data?.completion_eval_count ?? data?.eval_tokens ?? 0);
            return {
                prompt_tokens: input,
                completion_tokens: output,
                total_tokens: Number(usage.total_tokens ?? (input + output)),
                total_duration: Number(usage.total_duration ?? data?.total_duration ?? 0),
                load_duration: Number(usage.load_duration ?? data?.load_duration ?? 0),
                prompt_eval_duration: Number(usage.prompt_eval_duration ?? data?.prompt_eval_duration ?? 0),
                eval_duration: Number(usage.eval_duration ?? data?.eval_duration ?? 0)
            };
        }

        _cloneJsonPayload(payload) {
            try {
                return JSON.parse(JSON.stringify(payload ?? {}));
            } catch {
                if (payload && typeof payload === 'object') return { ...payload };
                return payload;
            }
        }

        _attachStreamMeta(data, meta = {}) {
            if (!data || typeof data !== 'object') return data;
            const safeMeta = {
                provider: String(meta?.provider || 'openai').toLowerCase(),
                streamIncomplete: !!meta?.streamIncomplete,
                recoveredByNonStream: !!meta?.recoveredByNonStream,
                fallbackFailed: !!meta?.fallbackFailed,
                sawDoneMarker: !!meta?.sawDoneMarker,
                sawTerminalSignal: !!meta?.sawTerminalSignal,
                finishReason: String(meta?.finishReason || '').trim(),
                fallbackReason: String(meta?.fallbackReason || '').trim()
            };
            try {
                Object.defineProperty(data, '__libraStreamMeta', {
                    value: safeMeta,
                    enumerable: false,
                    configurable: true,
                    writable: true
                });
            } catch {
                data.__libraStreamMeta = safeMeta;
            }
            return data;
        }

        _buildNonStreamFallbackRequest(url, body, provider = 'openai') {
            const normalizedProvider = String(provider || 'openai').toLowerCase();
            const fallbackBody = this._cloneJsonPayload(body);
            let fallbackUrl = String(url || '').trim();
            if (fallbackBody && typeof fallbackBody === 'object' && 'stream' in fallbackBody) {
                fallbackBody.stream = false;
            }
            if (normalizedProvider === 'gemini') {
                if (fallbackBody && typeof fallbackBody === 'object' && 'stream' in fallbackBody) {
                    delete fallbackBody.stream;
                }
                fallbackUrl = fallbackUrl
                    .replace(/:streamGenerateContent(?=[/?]|$)/i, ':generateContent')
                    .replace(/([?&])alt=sse(?:&|$)/i, '$1')
                    .replace(/[?&]$/i, '');
            }
            return { url: fallbackUrl, body: fallbackBody };
        }

        _extractStreamMeta(data) {
            const meta = data?.__libraStreamMeta;
            if (!meta || typeof meta !== 'object') return null;
            return {
                provider: String(meta?.provider || '').trim().toLowerCase(),
                streamIncomplete: meta?.streamIncomplete === true,
                recoveredByNonStream: meta?.recoveredByNonStream === true,
                fallbackFailed: meta?.fallbackFailed === true,
                sawDoneMarker: meta?.sawDoneMarker === true,
                sawTerminalSignal: meta?.sawTerminalSignal === true,
                finishReason: String(meta?.finishReason || '').trim(),
                fallbackReason: String(meta?.fallbackReason || '').trim()
            };
        }

        _shouldRecoverEmptyOpenAIStream(streamMeta = null) {
            if (!streamMeta || typeof streamMeta !== 'object') return false;
            return !streamMeta.recoveredByNonStream
                && !streamMeta.sawDoneMarker
                && !streamMeta.sawTerminalSignal
                && !String(streamMeta.finishReason || '').trim();
        }

        async _recoverEmptyOpenAIStreamIfNeeded(data, content, streamMeta, context = {}) {
            const normalizedContent = String(content || '').trim();
            const useNonStreaming = context?.useNonStreaming === true;
            const provider = String(context?.provider || streamMeta?.provider || 'openai').trim().toLowerCase();
            const effectiveMeta = streamMeta && typeof streamMeta === 'object'
                ? streamMeta
                : this._extractStreamMeta(data);
            if (normalizedContent || useNonStreaming || !this._shouldRecoverEmptyOpenAIStream(effectiveMeta)) {
                return { data, content: normalizedContent, streamMeta: effectiveMeta };
            }
            if (MemoryEngine.CONFIG?.debug) {
                console.warn('[LIBRA][LLM Empty Stream Recovery] Retrying empty stream once without streaming', {
                    provider,
                    finishReason: effectiveMeta?.finishReason || '',
                    sawDoneMarker: !!effectiveMeta?.sawDoneMarker,
                    sawTerminalSignal: !!effectiveMeta?.sawTerminalSignal
                });
            }
            try {
                const fallbackRequest = this._buildNonStreamFallbackRequest(context?.url, context?.body, provider);
                const recovered = await this._fetch(fallbackRequest.url, context?.headers, fallbackRequest.body, context?.timeoutMs);
                return {
                    data: recovered,
                    content: this._extractOpenAIResponseText(recovered),
                    streamMeta: {
                        ...(effectiveMeta || this._buildDirectResponseMeta(provider, 'empty-stream-without-terminal')),
                        provider,
                        recoveredByNonStream: true,
                        fallbackFailed: false,
                        fallbackReason: 'empty-stream-without-terminal'
                    }
                };
            } catch (fallbackError) {
                if (MemoryEngine.CONFIG?.debug) {
                    console.warn('[LIBRA][LLM Empty Stream Recovery] Non-stream retry failed; keeping empty streamed result', {
                        provider,
                        error: fallbackError?.message || String(fallbackError)
                    });
                }
                return {
                    data,
                    content: normalizedContent,
                    streamMeta: {
                        ...(effectiveMeta || this._buildDirectResponseMeta(provider, 'empty-stream-recovery-failed')),
                        provider,
                        fallbackFailed: true,
                        fallbackReason: 'empty-stream-recovery-failed'
                    }
                };
            }
        }

        _summarizeEmptyResponsePayload(data, providerLabel = 'LLM') {
            const choice = data?.choices?.[0] || null;
            const message = choice?.message || null;
            const candidate = data?.candidates?.[0] || null;
            const safePreview = (() => {
                try {
                    const raw = JSON.stringify(data);
                    if (!raw) return '';
                    return raw.length > 700 ? `${raw.slice(0, 697)}...` : raw;
                } catch {
                    return String(data || '').slice(0, 700);
                }
            })();
            return {
                provider: providerLabel,
                topLevelKeys: Object.keys(data || {}).slice(0, 20),
                hasChoices: Array.isArray(data?.choices),
                choicesLength: Array.isArray(data?.choices) ? data.choices.length : 0,
                hasCandidates: Array.isArray(data?.candidates),
                candidatesLength: Array.isArray(data?.candidates) ? data.candidates.length : 0,
                choiceKeys: choice && typeof choice === 'object' ? Object.keys(choice).slice(0, 20) : [],
                messageKeys: message && typeof message === 'object' ? Object.keys(message).slice(0, 20) : [],
                candidateKeys: candidate && typeof candidate === 'object' ? Object.keys(candidate).slice(0, 20) : [],
                outputItems: Array.isArray(data?.output) ? data.output.length : 0,
                messageContentType: Array.isArray(message?.content) ? 'array' : typeof message?.content,
                choiceTextType: typeof choice?.text,
                outputTextType: typeof data?.output_text,
                responseType: typeof data?.response,
                isEmbeddingPayload: data?.object === 'list' && Array.isArray(data?.data) && Array.isArray(data?.data?.[0]?.embedding),
                stopReason: data?.choices?.[0]?.finish_reason || data?.stop_reason || data?.candidates?.[0]?.finishReason || '',
                errorMessage: data?.error?.message || '',
                rawPreview: safePreview
            };
        }

        _ensureNonEmptyText(content, data, providerLabel = 'LLM') {
            const text = String(content || '').trim();
            if (text) return text;
            const isEmbeddingPayload = data?.object === 'list'
                && Array.isArray(data?.data)
                && Array.isArray(data?.data?.[0]?.embedding);
            if (isEmbeddingPayload) {
                console.warn('[LIBRA][LLM Empty Response Debug]', this._summarizeEmptyResponsePayload(data, providerLabel));
                throw new LIBRAError(`${providerLabel} returned embedding payload on a chat request (possible /chat/completions and /embeddings route mixup)`, 'WRONG_ENDPOINT', data);
            }
            const finishReason = data?.candidates?.[0]?.finishReason
                || data?.choices?.[0]?.finish_reason
                || data?.stop_reason
                || data?.error?.message
                || 'unknown';
            console.warn('[LIBRA][LLM Empty Response Debug]', this._summarizeEmptyResponsePayload(data, providerLabel));
            throw new LIBRAError(`${providerLabel} returned no text content (finishReason=${finishReason})`, 'EMPTY_RESPONSE', data);
        }

        _shouldUseRisuProxy(url, requestInit = null) {
            return false;
        }

        _toPlainHeaders(headers) {
            if (!headers) return {};
            if (typeof Headers !== 'undefined' && headers instanceof Headers) {
                return Object.fromEntries(headers.entries());
            }
            if (Array.isArray(headers)) {
                try {
                    return Object.fromEntries(headers);
                } catch {
                    return {};
                }
            }
            if (typeof headers === 'object') return { ...headers };
            return {};
        }

        _isJsonLikeRequest(requestInit = {}) {
            const headers = this._toPlainHeaders(requestInit?.headers);
            const contentType = String(
                headers['Content-Type']
                || headers['content-type']
                || ''
            ).trim().toLowerCase();
            if (contentType.includes('application/json')) return true;
            const body = requestInit?.body;
            if (typeof body === 'string') {
                const trimmed = body.trim();
                return trimmed.startsWith('{') || trimmed.startsWith('[');
            }
            return false;
        }

        _buildRisuProxyRequest(url, requestInit = {}, timeoutMs = 30000) {
            const originalHeaders = this._toPlainHeaders(requestInit?.headers);
            delete originalHeaders.host;
            delete originalHeaders.Host;
            delete originalHeaders.origin;
            delete originalHeaders.Origin;
            delete originalHeaders['content-length'];
            delete originalHeaders['Content-Length'];
            return {
                url: '/proxy2',
                requestInit: {
                    ...requestInit,
                    headers: {
                        'risu-url': encodeURIComponent(String(url || '').trim()),
                        'risu-header': encodeURIComponent(JSON.stringify(originalHeaders)),
                        'risu-timeout-ms': String(Math.max(1000, Number(timeoutMs || 30000))),
                        ...originalHeaders
                    }
                }
            };
        }

        async _fetchRaw(url, requestInit, timeoutMs = 25000) {
            const effectiveTimeoutMs = Math.max(3000, Number(timeoutMs) || 30000);
            let timeoutId = null;
            const bridgeApi = getLibraApiBridge();
            const fetchFn = (typeof bridgeApi?.nativeFetch === 'function' && bridgeApi.nativeFetch.bind(bridgeApi))
                || (typeof risuai?.nativeFetch === 'function' && risuai.nativeFetch.bind(risuai))
                || (typeof bridgeApi?.risuFetch === 'function' && bridgeApi.risuFetch.bind(bridgeApi))
                || (typeof risuai?.risuFetch === 'function' && risuai.risuFetch.bind(risuai))
                || null;
            const useNativeFetch = typeof fetchFn === 'function';
            const controller = (!useNativeFetch && typeof AbortController !== 'undefined' && !requestInit?.signal)
                ? new AbortController()
                : null;
            const timeoutPromise = new Promise((_, reject) => {
                timeoutId = setTimeout(() => {
                    try { controller?.abort?.(); } catch {}
                    reject(new LIBRAError('API Request timed out', 'TIMEOUT'));
                }, effectiveTimeoutMs);
            });

            const fetchPromise = (async () => {
                let targetUrl = url;
                let targetInit = { ...(requestInit || {}) };
                if (this._shouldUseRisuProxy(url, targetInit)) {
                    const proxied = this._buildRisuProxyRequest(url, targetInit, effectiveTimeoutMs);
                    targetUrl = proxied.url;
                    targetInit = { ...(proxied.requestInit || {}) };
                }
                if (isProbablyLocalNetworkUrl(targetUrl) && !targetInit.networkRoute) {
                    targetInit.networkRoute = 'local_network';
                }
                if (useNativeFetch) {
                    // Strict @api 3.0 compliance: never pass AbortSignal to nativeFetch/risuFetch
                    delete targetInit.signal;
                    targetInit.requestTimeoutMs = effectiveTimeoutMs;
                    const res = await fetchFn(targetUrl, targetInit);
                    if (!res) {
                        return { ok: false, status: 500, text: async () => 'RisuAI internal fetch error (undefined response)' };
                    }
                    return res;
                }
                if (controller) targetInit.signal = controller.signal;
                const webFetch = globalThis?.fetch;
                if (typeof webFetch === 'function') {
                    return webFetch.call(globalThis, targetUrl, targetInit);
                }
                throw new LIBRAError('No nativeFetch/fetch available', 'NO_FETCH');
            })();
            fetchPromise.catch(() => {});
            try {
                return await Promise.race([fetchPromise, timeoutPromise]);
            } finally {
                if (timeoutId != null && typeof clearTimeout === 'function') {
                    clearTimeout(timeoutId);
                }
            }
        }

        async _fetchWithRetry(url, requestInit, timeoutMs = 30000, retryOptions = {}) {
            const maxRetries = Math.max(0, Math.min(3, Number(retryOptions?.retries ?? 2)));
            let routeKey = String(retryOptions?.routeKey || '').trim();
            if (!routeKey) {
                try { routeKey = new URL(String(url)).origin; } catch { routeKey = String(url || 'default').slice(0, 80); }
            }
            const deadlineAt = Date.now() + Math.max(5000, Number(timeoutMs || 30000)) * (maxRetries + 1);
            let attempt = 0;
            while (true) {
                const release = await ProviderConcurrencyGate.acquire(routeKey, Math.min(15000, Number(timeoutMs || 30000)));
                let response = null;
                try {
                    response = await this._fetchRaw(url, requestInit, timeoutMs);
                } catch (err) {
                    release();
                    const isTransient = err?.code === 'TIMEOUT' || /network|fetch|reset|econn/i.test(String(err?.message || ''));
                    if (attempt >= maxRetries || !isTransient || Date.now() + 300 >= deadlineAt) {
                        throw err;
                    }
                    attempt += 1;
                    const backoffMs = Math.min(4000, (350 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 200));
                    await new Promise(r => setTimeout(r, backoffMs));
                    continue;
                }
                release();
                if (response && response.ok) {
                    ProviderConcurrencyGate.reportSuccess(routeKey, response.headers);
                    return response;
                }
                const status = Number(response?.status || 0);
                const retryableHttp = status === 429 || status === 502 || status === 503 || status === 504 || status === 529;
                if (attempt < maxRetries && retryableHttp && Date.now() + 300 < deadlineAt) {
                    const resetHint = ProviderConcurrencyGate.reportRateLimit(routeKey, status, response?.headers);
                    attempt += 1;
                    const backoffMs = Math.min(8000, Math.max(resetHint, 350 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 250));
                    if (Date.now() + backoffMs < deadlineAt) {
                        await new Promise(r => setTimeout(r, backoffMs));
                        continue;
                    }
                }
                return response;
            }
        }

        async _fetch(url, headers, body, timeoutMs = 30000, retryOptions = {}) {
            if (MemoryEngine.CONFIG?.debug) {
                console.warn("[LIBRA Debug] API Request Payload:", JSON.stringify(body, null, 2));
            }
            const response = await this._fetchWithRetry(url, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(body)
            }, timeoutMs, retryOptions);
            if (!response || !response.ok) {
                const status = response?.status || 'Unknown';
                const errorBody = await response?.text?.().catch(() => 'No error body') || 'No response';
                const err = new LIBRAError(`API Error: ${status} - ${errorBody}`, 'API_ERROR');
                err.status = Number(status) || 0;
                throw err;
            }
            if (typeof response.text === 'function') {
                const rawText = await response.text();
                try {
                    return JSON.parse(rawText);
                } catch (err) {
                    throw new LIBRAError(`Invalid JSON response: ${err?.message || 'parse failed'}`, 'INVALID_JSON');
                }
            }
            return await response.json();
        }

        async _fetchStream(url, headers, body, timeoutMs = 30000, provider = 'openai', streamOptions = {}) {
            if (MemoryEngine.CONFIG?.debug) {
                console.warn(`[LIBRA Debug] API Request (Stream) [${provider}] Payload:`, JSON.stringify(body, null, 2));
            }
            const response = await this._fetchWithRetry(url, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(body)
            }, timeoutMs, { retries: streamOptions?.retries ?? 1, routeKey: streamOptions?.routeKey || '' });

            if (!response || !response.ok) {
                const status = response?.status || 'Unknown';
                const errorBody = await response?.text().catch(() => 'No error body') || 'No response';
                throw new LIBRAError(`API Error (${provider}): ${status} - ${errorBody}`, 'API_ERROR');
            }

            if (!response?.body || typeof response.body.getReader !== 'function') {
                return await response.json();
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullText = '';
            let lastPartial = '';
            let streamDone = false;
            let usage = {};
            let sawDoneMarker = false;
            let sawTerminalSignal = false;
            let finishReason = '';
            let sawAnyPayload = false;
            let sawParseFailure = false;
            const disableNonStreamRecovery = streamOptions?.disableNonStreamRecovery === true;
            const normalizedProvider = canonicalProvider(provider || 'openai');
            const isAnthropicStyle = normalizedProvider === 'anthropic' || normalizedProvider === 'claude';
            const isOpenAIStyle = !isAnthropicStyle
                && normalizedProvider !== 'gemini';
            const rememberFinishReason = (reason) => {
                const normalizedReason = String(reason || '').trim();
                if (!normalizedReason || normalizedReason === 'null' || normalizedReason === 'undefined') return;
                finishReason = normalizedReason;
                sawTerminalSignal = true;
            };
            const inspectStreamPayload = (parsed) => {
                if (!parsed || typeof parsed !== 'object') return;
                sawAnyPayload = true;
                if (parsed?.usage && typeof parsed.usage === 'object') usage = parsed.usage;
                if (parsed?.usageMetadata && typeof parsed.usageMetadata === 'object') usage = parsed.usageMetadata;
                if (isAnthropicStyle) {
                    const eventType = String(parsed?.type || '').trim().toLowerCase();
                    if (eventType === 'message_stop') {
                        sawTerminalSignal = true;
                        if (!finishReason) finishReason = 'message_stop';
                    }
                    rememberFinishReason(parsed?.delta?.stop_reason || parsed?.stop_reason || parsed?.message?.stop_reason);
                    return;
                }
                if (normalizedProvider === 'gemini') {
                    rememberFinishReason(parsed?.candidates?.[0]?.finishReason || parsed?.promptFeedback?.blockReason);
                    return;
                }
                if (normalizedProvider === 'ollama') {
                    if ((parsed?.prompt_eval_count ?? parsed?.eval_count) != null) {
                        usage = this._normalizeOllamaUsage(parsed);
                    }
                    if (parsed?.done === true) {
                        sawTerminalSignal = true;
                        rememberFinishReason(parsed?.done_reason || 'done');
                    }
                    return;
                }
                const eventType = String(parsed?.type || '').trim().toLowerCase();
                if (eventType === 'response.completed' || eventType === 'message_stop') {
                    sawTerminalSignal = true;
                    if (!finishReason) finishReason = eventType;
                } else if (eventType === 'response.failed') {
                    sawTerminalSignal = true;
                    rememberFinishReason(parsed?.response?.status || 'response.failed');
                }
                rememberFinishReason(parsed?.choices?.[0]?.finish_reason || parsed?.stop_reason || parsed?.response?.status);
            };
            const appendStreamText = (parsed) => {
                if (!parsed || typeof parsed !== 'object') return;
                if (isAnthropicStyle) {
                    if (parsed?.type === 'content_block_delta' && parsed?.delta?.text) {
                        fullText += parsed.delta.text;
                    }
                    return;
                }
                if (normalizedProvider === 'gemini') {
                    fullText += this._extractTextParts(parsed?.candidates?.[0]?.content, true) || '';
                    return;
                }
                if (normalizedProvider === 'ollama') {
                    const chunkText = parsed?.message?.content ?? parsed?.response ?? '';
                    if (typeof chunkText === 'string' && chunkText) {
                        fullText += chunkText;
                    }
                    return;
                }
                fullText += this._extractOpenAIStreamText(parsed);
            };

            const idleTimeoutMs = Math.min(Math.max(Number(timeoutMs || 30000), 10000), 45000);
            const readNextWithTimeout = () => {
                let t = null;
                return Promise.race([
                    reader.read(),
                    new Promise((_, reject) => {
                        t = setTimeout(() => reject(new LIBRAError('SSE stream idle timeout', 'STREAM_TIMEOUT')), idleTimeoutMs);
                    })
                ]).finally(() => { if (t) clearTimeout(t); });
            };
            const isSseMetadataLine = (line) => /^(?:event|id|retry)\s*:|^:/i.test(line);
            const stripSseDataPrefix = (line) => line.replace(/^data:\s?/, '');

            try {
                while (!streamDone) {
                    const { done, value } = await readNextWithTimeout();
                    if (done) break;

                    const chunk = decoder.decode(value, { stream: true });
                    const lines = (lastPartial + chunk).split(/\r?\n/);
                    lastPartial = lines.pop() || '';

                    for (const line of lines) {
                        const trimmedLine = String(line || '').trim();
                        if (!trimmedLine || isSseMetadataLine(trimmedLine)) continue;

                        if (isOpenAIStyle || normalizedProvider === 'gemini') {
                            const isSseLine = /^data:/i.test(trimmedLine);
                            if (!isSseLine && !isOpenAIStyle) continue;
                            const dataStr = (isSseLine ? stripSseDataPrefix(trimmedLine) : trimmedLine).trim();
                            if (!dataStr) continue;
                            if (dataStr === '[DONE]') {
                                sawDoneMarker = true;
                                streamDone = true;
                                break;
                            }
                            try {
                                const parsed = JSON.parse(dataStr);
                                inspectStreamPayload(parsed);
                                appendStreamText(parsed);
                            } catch {
                                sawParseFailure = true;
                            }
                        } else if (isAnthropicStyle) {
                            if (!/^data:/i.test(trimmedLine)) continue;
                            const dataStr = stripSseDataPrefix(trimmedLine).trim();
                            if (!dataStr) continue;
                            try {
                                const parsed = JSON.parse(dataStr);
                                inspectStreamPayload(parsed);
                                appendStreamText(parsed);
                            } catch {
                                sawParseFailure = true;
                            }
                        }
                    }
                }
                const tailLine = String(lastPartial || '').trim();
                if (tailLine && !streamDone && !isSseMetadataLine(tailLine)) {
                    if (isOpenAIStyle || normalizedProvider === 'gemini') {
                        const rawTail = (/^data:/i.test(tailLine) ? stripSseDataPrefix(tailLine) : tailLine).trim();
                        if (rawTail && rawTail !== '[DONE]') {
                            try {
                                const parsed = JSON.parse(rawTail);
                                inspectStreamPayload(parsed);
                                appendStreamText(parsed);
                            } catch {
                                sawParseFailure = true;
                            }
                        }
                    } else if (isAnthropicStyle && /^data:/i.test(tailLine)) {
                        try {
                            const parsed = JSON.parse(stripSseDataPrefix(tailLine).trim());
                            inspectStreamPayload(parsed);
                            appendStreamText(parsed);
                        } catch {
                            sawParseFailure = true;
                        }
                    }
                }
            } finally {
                reader.releaseLock();
            }

            const streamIncomplete = !sawDoneMarker
                && !sawTerminalSignal
                && (!sawAnyPayload || sawParseFailure || String(fullText || '').trim().length > 0);
            const streamMeta = {
                provider: normalizedProvider,
                streamIncomplete,
                recoveredByNonStream: false,
                fallbackFailed: false,
                sawDoneMarker,
                sawTerminalSignal,
                finishReason,
                fallbackReason: streamIncomplete
                    ? `${sawParseFailure ? 'stream-parse-incomplete' : 'stream-terminal-missing'}${disableNonStreamRecovery ? '|recovery-disabled' : ''}`
                    : ''
            };
            const finalizeStreamResponse = () => {
                if (isAnthropicStyle) {
                    return this._attachStreamMeta({ content: [{ type: 'text', text: fullText }], usage }, streamMeta);
                }
                if (normalizedProvider === 'gemini') {
                    return this._attachStreamMeta({ candidates: [{ content: { parts: [{ text: fullText }] } }], usage }, streamMeta);
                }
                if (normalizedProvider === 'ollama') {
                    return this._attachStreamMeta({ message: { role: 'assistant', content: fullText }, usage }, streamMeta);
                }
                return this._attachStreamMeta({ choices: [{ message: { content: fullText } }], usage }, streamMeta);
            };

            if (!streamIncomplete) {
                return finalizeStreamResponse();
            }

            if (disableNonStreamRecovery) {
                if (MemoryEngine.CONFIG?.debug) {
                    console.warn('[LIBRA][LLM Stream Recovery] Incomplete stream detected, but non-stream retry is disabled for this request', {
                        provider: normalizedProvider,
                        finishReason,
                        sawDoneMarker,
                        sawTerminalSignal,
                        sawAnyPayload,
                        sawParseFailure
                    });
                }
                return finalizeStreamResponse();
            }

            if (MemoryEngine.CONFIG?.debug) {
                console.warn('[LIBRA][LLM Stream Recovery] Incomplete stream detected, retrying once without streaming', {
                    provider: normalizedProvider,
                    finishReason,
                    sawDoneMarker,
                    sawTerminalSignal,
                    sawAnyPayload,
                    sawParseFailure
                });
            }

            const fallbackRequest = this._buildNonStreamFallbackRequest(url, body, normalizedProvider);
            try {
                const recovered = await this._fetch(fallbackRequest.url, headers, fallbackRequest.body, timeoutMs);
                return this._attachStreamMeta(recovered, {
                    ...streamMeta,
                    recoveredByNonStream: true
                });
            } catch (fallbackError) {
                if (MemoryEngine.CONFIG?.debug) {
                    console.warn('[LIBRA][LLM Stream Recovery] Non-stream retry failed; keeping streamed partial result', {
                        provider: normalizedProvider,
                        finishReason,
                        error: fallbackError?.message || String(fallbackError)
                    });
                }
                streamMeta.fallbackFailed = true;
                return finalizeStreamResponse();
            }
        }
    }

    const COPILOT_MODEL_MAP = {
        'gpt-4.1': 'gpt-4o',
        'gpt-4.1-mini': 'gpt-4o-mini',
        'gpt-4.1-nano': 'gpt-4o-mini'
    };
    const COPILOT_CODE_VERSION = '1.85.0';
    const COPILOT_CHAT_VERSION = '0.22.0';
    const COPILOT_USER_AGENT = `GitHubCopilotChat/${COPILOT_CHAT_VERSION}`;
    const COPILOT_TOKEN_URL = 'https://api.github.com/copilot_internal/v2/token';
    const COPILOT_TOKEN_CACHE_KEY = 'copilot_tid_token';
    const COPILOT_TOKEN_EXPIRY_KEY = 'copilot_tid_token_expiry';
    const isGLMLikeConfig = (llmConfig = {}) => {
        const model = String(llmConfig?.model || '').trim().toLowerCase();
        const url = String(llmConfig?.url || '').trim().toLowerCase();
        const provider = String(llmConfig?.provider || '').trim().toLowerCase();
        return /^glm[-\d.]/i.test(model)
            || /(?:open\.)?bigmodel\.cn|zhipu/i.test(url)
            || (provider === 'custom' && /^glm/i.test(model));
    };
    const isClaudeLikeConfig = (llmConfig = {}) => {
        const model = String(llmConfig?.model || '').trim().toLowerCase();
        const url = String(llmConfig?.url || '').trim().toLowerCase();
        const provider = String(llmConfig?.provider || '').trim().toLowerCase();
        return /claude|anthropic/.test(model)
            || /anthropic|claude/.test(url)
            || provider === 'claude';
    };
    const isGeminiLikeConfig = (llmConfig = {}) => {
        const model = String(llmConfig?.model || '').trim().toLowerCase();
        const url = String(llmConfig?.url || '').trim().toLowerCase();
        const provider = String(llmConfig?.provider || '').trim().toLowerCase();
        return /gemini|google\/gemma|gemma/.test(model)
            || /generativelanguage|googleapis|gemini|vertex/.test(url)
            || provider === 'gemini'
            || provider === 'vertex';
    };
    const isDeepSeekLikeConfig = (llmConfig = {}) => {
        const model = String(llmConfig?.model || '').trim().toLowerCase();
        const url = String(llmConfig?.url || '').trim().toLowerCase();
        const provider = String(llmConfig?.provider || '').trim().toLowerCase();
        return /deepseek/.test(model)
            || /deepseek/.test(url)
            || provider === 'deepseek';
    };
    const isKimiLikeConfig = (llmConfig = {}) => {
        const model = String(llmConfig?.model || '').trim().toLowerCase();
        const url = String(llmConfig?.url || '').trim().toLowerCase();
        const provider = String(llmConfig?.provider || '').trim().toLowerCase();
        return /kimi|moonshot/.test(model)
            || /moonshot|kimi/.test(url)
            || provider === 'kimi';
    };
    const detectReasoningFamily = (llmConfig = {}) => {
        if (isGLMLikeConfig(llmConfig)) return 'glm';
        if (isClaudeLikeConfig(llmConfig)) return 'claude';
        if (isGeminiLikeConfig(llmConfig)) return 'gemini';
        if (isDeepSeekLikeConfig(llmConfig)) return 'deepseek';
        if (isKimiLikeConfig(llmConfig)) return 'kimi';
        return 'gpt';
    };
    const getEffectiveReasoningRuntimeFamily = (llmConfig = {}) => {
        const requested = String(llmConfig?.reasoningPreset || 'auto').trim().toLowerCase();
        if (requested === 'gpt' || requested === 'gemini' || requested === 'claude' || requested === 'deepseek' || requested === 'kimi' || requested === 'glm') return requested;
        return detectReasoningFamily(llmConfig);
    };
    const inferEffortFromBudget = (budgetTokens = 0, fallback = 'none') => {
        const budget = Math.max(0, parseInt(budgetTokens, 10) || 0);
        if (budget >= 12000) return 'high';
        if (budget >= 4096) return 'medium';
        if (budget >= 1024) return 'low';
        return String(fallback || 'none').toLowerCase();
    };
    const resolveProviderBaseUrl = (provider, rawUrl, mode = 'llm') => {
        const normalizedProvider = canonicalProvider(provider || 'openai');
        const normalizedRawUrl = String(rawUrl || '').trim();
        if (normalizedRawUrl) return normalizedRawUrl;
        const directDef = DIRECT_LLM_PROVIDER_REGISTRY[normalizedProvider];
        if (directDef && mode === 'llm') return directDef.baseUrl;
        if (normalizedProvider === 'openai') return 'https://api.openai.com';
        if (normalizedProvider === 'openrouter') return 'https://openrouter.ai/api';
        if (normalizedProvider === 'ollama_cloud' && mode === 'llm') return 'https://ollama.com/v1/chat/completions';
        if (normalizedProvider === 'ollama') return mode === 'embed' ? 'http://127.0.0.1:11434' : 'http://127.0.0.1:11434';
        if (normalizedProvider === 'lmstudio') return 'http://127.0.0.1:1234';
        if (normalizedProvider === 'nanogpt') return 'https://nano-gpt.com/api';
        if (normalizedProvider === 'copilot' && mode === 'llm') return 'https://api.githubcopilot.com';
        if (normalizedProvider === 'voyageai' && mode === 'embed') return 'https://api.voyageai.com';
        if (normalizedProvider === 'cohere' && mode === 'embed') return 'https://api.cohere.com';
        if (normalizedProvider === 'jina' && mode === 'embed') return 'https://api.jina.ai';
        if (normalizedProvider === 'mistral' && mode === 'embed') return 'https://api.mistral.ai';
        return normalizedRawUrl;
    };
    const isOpenAICompatibleOllamaChatEndpoint = (rawUrl = '') => /\/chat\/completions$/i.test(String(rawUrl || '').trim().replace(/\/$/, ''));
    const normalizeGeminiApiEndpoint = (rawUrl, model, action = 'generateContent') => {
        const normalizedAction = action === 'embedContent'
            ? 'embedContent'
            : action === 'streamGenerateContent'
                ? 'streamGenerateContent'
                : 'generateContent';
        const cleanedModel = String(model || '').trim();
        let baseUrl = String(rawUrl || '').trim();
        if (!baseUrl) {
            baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
        }
        baseUrl = baseUrl.replace(/\/$/, '');
        if (!/generativelanguage\.googleapis\.com/i.test(baseUrl)) {
            return /:[a-zA-Z]+$/.test(baseUrl)
                ? baseUrl
                : `${baseUrl}/models/${cleanedModel}:${normalizedAction}`;
        }
        if (!/\/v[0-9][^/]*$/i.test(baseUrl) && !/\/v[0-9][^/]*\/models\//i.test(baseUrl)) {
            baseUrl += '/v1beta';
        }
        if (new RegExp(`:${normalizedAction}$`, 'i').test(baseUrl)) return baseUrl;
        if (/\/models\/[^/:]+$/i.test(baseUrl)) return `${baseUrl}:${normalizedAction}`;
        if (/\/models\//i.test(baseUrl)) return baseUrl;
        return `${baseUrl}/models/${cleanedModel}:${normalizedAction}`;
    };
    const normalizeOllamaApiEndpoint = (rawUrl, action = 'chat') => {
        const normalizedAction = action === 'generate' ? 'generate' : 'chat';
        let baseUrl = String(rawUrl || '').trim();
        if (!baseUrl) {
            baseUrl = 'https://ollama.com';
        }
        baseUrl = baseUrl.replace(/\/$/, '');
        if (normalizedAction === 'chat' && isOpenAICompatibleOllamaChatEndpoint(baseUrl)) return baseUrl;
        if (new RegExp(`/api/${normalizedAction}$`, 'i').test(baseUrl)) return baseUrl;
        if (/\/api$/i.test(baseUrl)) return `${baseUrl}/${normalizedAction}`;
        return `${baseUrl}/api/${normalizedAction}`;
    };

    class OpenAIProvider extends BaseProvider {
        async _getCopilotBearerToken(rawToken) {
            const sourceToken = String(rawToken || '').replace(/[^\x20-\x7E]/g, '').trim();
            if (!sourceToken) return '';
            const tokenHash = TokenizerEngine.simpleHash(sourceToken);
            const tokenCacheKey = `${COPILOT_TOKEN_CACHE_KEY}:${tokenHash}`;
            const expiryCacheKey = `${COPILOT_TOKEN_EXPIRY_KEY}:${tokenHash}`;
            try {
                const cachedToken = String(await risuai.pluginStorage.getItem(tokenCacheKey) || '').trim();
                const cachedExpiry = Number(await risuai.pluginStorage.getItem(expiryCacheKey) || 0);
                if (cachedToken && Number.isFinite(cachedExpiry) && Date.now() < cachedExpiry - 60000) {
                    return cachedToken;
                }
            } catch {}

            try {
                const response = await this._fetchRaw(COPILOT_TOKEN_URL, {
                    method: 'GET',
                    headers: {
                        'Accept': 'application/json',
                        'Authorization': `Bearer ${sourceToken}`,
                        'Origin': 'vscode-file://vscode-app',
                        'Editor-Version': `vscode/${COPILOT_CODE_VERSION}`,
                        'Editor-Plugin-Version': `copilot-chat/${COPILOT_CHAT_VERSION}`,
                        'Copilot-Integration-Id': 'vscode-chat',
                        'User-Agent': COPILOT_USER_AGENT
                    }
                }, 12000);
                if (!response.ok) return sourceToken;
                const data = await response.json().catch(() => null);
                const token = String(data?.token || '').trim();
                const expiry = Number(data?.expires_at || 0) * 1000;
                if (!token) return sourceToken;
                try {
                    await risuai.pluginStorage.setItem(tokenCacheKey, token);
                    await risuai.pluginStorage.setItem(expiryCacheKey, String(expiry || (Date.now() + 30 * 60 * 1000)));
                } catch {}
                return token;
            } catch {
                return sourceToken;
            }
        }

        async callLLM(config, systemPrompt, userContent, options) {
            const provider = canonicalProvider(config.llm.provider || 'openai');
            if (!providerAllowsEmptyKey(provider)) {
                this._checkKey(config.llm.key);
            }
            const useNonStreaming = this._shouldUseNonStreaming(options);
            const streamRequestOptions = {
                disableNonStreamRecovery: options?.disableNonStreamRecovery === true
            };
            const wantsResponsesApi = String(config?.llm?.requestFormat || options?.requestFormat || '').toLowerCase() === 'responses';
            const resolvedDirectUrl = resolveDirectProviderEndpoint(provider, config.llm.url, wantsResponsesApi ? 'responses' : 'chat');
            const endpointSuffix = wantsResponsesApi
                ? '/v1/responses'
                : ((provider === 'copilot' || provider === 'nanogpt' || (provider !== 'openrouter' && isGLMLikeConfig(config.llm)))
                    ? '/chat/completions'
                    : '/v1/chat/completions');
            const url = resolvedDirectUrl || this._normalizeUrl(resolveProviderBaseUrl(provider, config.llm.url, 'llm'), endpointSuffix);
            const authToken = provider === 'copilot'
                ? await this._getCopilotBearerToken(config.llm.key)
                : String(config.llm.key || '').trim();
            const headers = {
                'Content-Type': 'application/json'
            };
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }
            if (provider === 'openrouter' || provider === 'featherless') {
                headers['HTTP-Referer'] = 'https://risuai.xyz';
                headers['X-Title'] = 'Librarian System';
            } else if (provider === 'z-ai' || provider === 'z-ai-coding') {
                headers['Accept-Language'] = 'en-US,en';
            } else if (provider === 'copilot') {
                headers['Editor-Version'] = `vscode/${COPILOT_CODE_VERSION}`;
                headers['Editor-version'] = `vscode/${COPILOT_CODE_VERSION}`;
                headers['Editor-Plugin-Version'] = `copilot-chat/${COPILOT_CHAT_VERSION}`;
                headers['Editor-plugin-version'] = `copilot-chat/${COPILOT_CHAT_VERSION}`;
                headers['Copilot-Integration-Id'] = 'vscode-chat';
                headers['User-Agent'] = COPILOT_USER_AGENT;
                headers['X-Github-Api-Version'] = '2025-10-01';
                headers['X-Initiator'] = 'user';
            }

            let modelName = config.llm.model;
            if (provider === 'copilot' && COPILOT_MODEL_MAP[modelName]) {
                console.warn(`[LIBRA] Copilot: model "${modelName}" mapped to "${COPILOT_MODEL_MAP[modelName]}"`);
                modelName = COPILOT_MODEL_MAP[modelName];
            }
            const requestedTokens = options.maxTokens || 1000;
            const configuredMaxCompletionTokens = Math.max(0, parseInt(config.llm.maxCompletionTokens, 10) || 0);
            const runtimeReasoningConfig = { ...config.llm, model: modelName, provider };
            const reasoningPresetKey = getEffectiveReasoningRuntimeFamily(runtimeReasoningConfig);
            const claudeThinkingBudget = Math.max(1024, parseInt(config.llm.reasoningBudgetTokens, 10) || 1024);
            const forceThinkingDisabled = !!config.llm._forceThinkingDisabled;
            const parsedTemp = Number(config.llm.temp);
            const hasReasoningOptIn = String(config.llm.reasoningEffort || 'none').toLowerCase() !== 'none'
                || Number(config.llm.reasoningBudgetTokens || 0) >= 1024
                || String(config.llm.reasoningPreset || 'auto').toLowerCase() !== 'auto';

            if (wantsResponsesApi && /\/responses(?:\?|$)/i.test(url)) {
                const respBody = {
                    model: modelName,
                    instructions: String(systemPrompt || '').trim() || undefined,
                    input: [{ role: 'user', content: [{ type: 'input_text', text: String(userContent || '') }] }],
                    max_output_tokens: resolveProviderOutputBudget(requestedTokens, 0, configuredMaxCompletionTokens),
                    stream: !useNonStreaming
                };
                if (config.llm.reasoningEffort && config.llm.reasoningEffort !== 'none') {
                    respBody.reasoning = { effort: config.llm.reasoningEffort };
                } else if (Number.isFinite(parsedTemp)) {
                    respBody.temperature = parsedTemp;
                }
                const respData = useNonStreaming
                    ? await this._fetch(url, headers, respBody, config.llm.timeout)
                    : await this._fetchStream(url, headers, respBody, config.llm.timeout, provider, streamRequestOptions);
                const respText = this._ensureNonEmptyText(this._extractOpenAIResponseText(respData), respData, provider);
                return {
                    content: respText,
                    usage: respData?.usage || {},
                    streamMeta: useNonStreaming ? this._buildDirectResponseMeta(provider) : this._extractStreamMeta(respData)
                };
            }

            const body = {
                model: modelName,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userContent }
                ],
                temperature: Number.isFinite(parsedTemp) ? parsedTemp : 0.3,
                max_tokens: requestedTokens,
                stream: !useNonStreaming
            };
            const applyReasoningPayload = (targetBody, family, mode = 'primary') => {
                if (forceThinkingDisabled) {
                    if (family === 'glm') {
                        targetBody.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                        targetBody.thinking = {
                            type: 'disabled'
                        };
                    }
                    return;
                }
                if (family === 'glm' && (hasReasoningOptIn || String(config.llm.glmThinkingType || '').toLowerCase() === 'enabled')) {
                    targetBody.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                    targetBody.thinking = {
                        type: String(config.llm.glmThinkingType || 'enabled').toLowerCase() === 'disabled' ? 'disabled' : 'enabled'
                    };
                    return;
                }
                if (family === 'claude' && (config.llm.reasoningBudgetTokens || 0) >= 1024) {
                    targetBody.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS, claudeThinkingBudget + 1024);
                    targetBody.thinking = mode === 'copilot-claude-adaptive'
                        ? { type: 'adaptive' }
                        : {
                            type: 'enabled',
                            budget_tokens: claudeThinkingBudget
                        };
                    if (mode === 'copilot-claude-adaptive') {
                        targetBody.output_config = {
                            effort: inferEffortFromBudget(config.llm.reasoningBudgetTokens, config.llm.reasoningEffort || 'medium')
                        };
                    }
                    delete targetBody.temperature;
                    return;
                }
                if ((family === 'deepseek' || family === 'kimi') && hasReasoningOptIn) {
                    targetBody.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || 32768);
                    targetBody.thinking = {
                        type: 'enabled'
                    };
                    delete targetBody.temperature;
                    return;
                }
                if (family === 'gemini' && hasReasoningOptIn) {
                    const effort = inferEffortFromBudget(config.llm.reasoningBudgetTokens, config.llm.reasoningEffort || 'none');
                    if (effort === 'none') return;
                    if (mode === 'copilot-gemini-generation') {
                        targetBody.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                        targetBody.generationConfig = {
                            thinkingConfig: {
                                includeThoughts: false,
                                thinkingBudget: Math.max(1024, parseInt(config.llm.reasoningBudgetTokens, 10) || 1024)
                            }
                        };
                        return;
                    }
                    targetBody.reasoning_effort = effort;
                    targetBody.max_completion_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                    delete targetBody.max_tokens;
                    return;
                }
                if (config.llm.reasoningEffort && config.llm.reasoningEffort !== 'none') {
                    targetBody.reasoning_effort = config.llm.reasoningEffort;
                    targetBody.max_completion_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                    delete targetBody.max_tokens;
                    if (/^(o1|o3|o4|gpt-5)/i.test(modelName)) {
                        delete targetBody.temperature;
                    }
                }
            };
            if (reasoningPresetKey === 'glm' && (forceThinkingDisabled || hasReasoningOptIn || String(config.llm.glmThinkingType || '').toLowerCase() === 'enabled')) {
                body.max_tokens = Math.max(requestedTokens, configuredMaxCompletionTokens || DEFAULT_MAX_COMPLETION_TOKENS);
                body.thinking = forceThinkingDisabled
                    ? { type: 'disabled' }
                    : {
                        type: String(config.llm.glmThinkingType || 'enabled').toLowerCase() === 'disabled' ? 'disabled' : 'enabled'
                    };
            } else if (provider !== 'copilot') {
                applyReasoningPayload(body, reasoningPresetKey);
            }

            if (provider === 'copilot') {
                const payloadAttempts = [];
                const createBody = () => JSON.parse(JSON.stringify(body));
                if (reasoningPresetKey === 'claude') {
                    const adaptiveBody = createBody();
                    applyReasoningPayload(adaptiveBody, 'claude', 'copilot-claude-adaptive');
                    payloadAttempts.push({ body: adaptiveBody, label: 'copilot-claude-adaptive' });

                    const budgetBody = createBody();
                    applyReasoningPayload(budgetBody, 'claude', 'primary');
                    payloadAttempts.push({ body: budgetBody, label: 'copilot-claude-budget' });
                } else if (reasoningPresetKey === 'gemini') {
                    const effortBody = createBody();
                    applyReasoningPayload(effortBody, 'gemini', 'copilot-gemini-effort');
                    payloadAttempts.push({ body: effortBody, label: 'copilot-gemini-effort' });

                    const generationBody = createBody();
                    applyReasoningPayload(generationBody, 'gemini', 'copilot-gemini-generation');
                    payloadAttempts.push({ body: generationBody, label: 'copilot-gemini-generation' });
                } else if (reasoningPresetKey === 'deepseek' || reasoningPresetKey === 'kimi' || reasoningPresetKey === 'glm') {
                    if (MemoryEngine.CONFIG?.debug) {
                        console.log('[LIBRA][copilot] skipping provider-specific reasoning payload for unsupported family', {
                            model: modelName,
                            family: reasoningPresetKey
                        });
                    }
                } else {
                    const effortBody = createBody();
                    applyReasoningPayload(effortBody, reasoningPresetKey, 'primary');
                    payloadAttempts.push({ body: effortBody, label: `copilot-${reasoningPresetKey || 'gpt'}-effort` });
                }
                payloadAttempts.push({ body: createBody(), label: 'copilot-no-reasoning' });

                let lastError = null;
                for (const attempt of payloadAttempts) {
                    try {
                        let data = useNonStreaming
                            ? await this._fetch(url, headers, attempt.body, config.llm.timeout)
                            : await this._fetchStream(url, headers, attempt.body, config.llm.timeout, provider, streamRequestOptions);
                        let streamMeta = useNonStreaming
                            ? this._buildDirectResponseMeta(provider)
                            : this._extractStreamMeta(data);
                        let content = this._extractOpenAIResponseText(data);
                        ({
                            data,
                            content,
                            streamMeta
                        } = await this._recoverEmptyOpenAIStreamIfNeeded(data, content, streamMeta, {
                            useNonStreaming,
                            provider,
                            url,
                            headers,
                            body: attempt.body,
                            timeoutMs: config.llm.timeout
                        }));
                        content = this._ensureNonEmptyText(content, data, provider);
                        if (MemoryEngine.CONFIG?.debug) {
                            console.log('[LIBRA][copilot] reasoning attempt succeeded', {
                                model: modelName,
                                family: reasoningPresetKey,
                                attempt: attempt.label
                            });
                        }
                        return {
                            content,
                            usage: data.usage || {},
                            streamMeta
                        };
                    } catch (error) {
                        lastError = error;
                        if (MemoryEngine.CONFIG?.debug) {
                            console.warn('[LIBRA][copilot] reasoning attempt failed', {
                                model: modelName,
                                family: reasoningPresetKey,
                                attempt: attempt.label,
                                error: error?.message || String(error)
                            });
                        }
                    }
                }
                throw lastError || new LIBRAError('Copilot request failed', 'API_ERROR');
            }

            let data = useNonStreaming
                ? await this._fetch(url, headers, body, config.llm.timeout)
                : await this._fetchStream(url, headers, body, config.llm.timeout, provider, streamRequestOptions);
            let streamMeta = useNonStreaming
                ? this._buildDirectResponseMeta(provider)
                : this._extractStreamMeta(data);
            let content = this._extractOpenAIResponseText(data);
            ({
                data,
                content,
                streamMeta
            } = await this._recoverEmptyOpenAIStreamIfNeeded(data, content, streamMeta, {
                useNonStreaming,
                provider,
                url,
                headers,
                body,
                timeoutMs: config.llm.timeout
            }));
            content = this._ensureNonEmptyText(content, data, provider);
            return {
                content,
                usage: data.usage || {},
                streamMeta
            };
        }

        async getEmbedding(config, text) {
            const provider = canonicalProvider(config.embed.provider || 'openai');
            if (!providerAllowsEmptyKey(provider) && provider !== 'custom') {
                this._checkKey(config.embed.key);
            }
            const baseUrl = resolveProviderBaseUrl(provider, config.embed.url, 'embed');
            const headers = { 'Content-Type': 'application/json' };
            if (String(config.embed.key || '').trim()) {
                headers['Authorization'] = `Bearer ${String(config.embed.key).trim()}`;
            }
            if (provider === 'cohere') {
                const url = joinProviderEndpoint(baseUrl || 'https://api.cohere.com', '/v2/embed');
                const body = { model: config.embed.model, texts: [text], input_type: 'search_document', embedding_types: ['float'], truncate: 'NONE' };
                const data = await this._fetch(url, headers, body, config.embed.timeout);
                return data?.embeddings?.float?.[0] || data?.embeddings?.[0];
            }
            const url = this._normalizeUrl(baseUrl, '/v1/embeddings');
            const body = { input: [text], model: config.embed.model };
            const data = await this._fetch(url, headers, body, config.embed.timeout);
            return data?.data?.[0]?.embedding;
        }
    }

    class AnthropicProvider extends BaseProvider {
        async callLLM(config, systemPrompt, userContent, options) {
            this._checkKey(config.llm.key);
            const useNonStreaming = this._shouldUseNonStreaming(options);
            const streamRequestOptions = {
                disableNonStreamRecovery: options?.disableNonStreamRecovery === true
            };
            let url = String(config.llm.url || '').trim();
            if (!url) url = 'https://api.anthropic.com';
            url = joinProviderEndpoint(url, '/v1/messages');
            const headers = {
                'Content-Type': 'application/json',
                'x-api-key': config.llm.key,
                'anthropic-version': '2023-06-01'
            };
            const requestedTokens = options.maxTokens || 1000;
            const configuredMaxCompletionTokens = Math.max(0, parseInt(config.llm.maxCompletionTokens, 10) || 0);
            const parsedTemp = Number(config.llm.temp);
            const thinkingBudget = (config.llm.reasoningBudgetTokens || 0) >= 1024
                ? Math.max(1024, parseInt(config.llm.reasoningBudgetTokens, 10) || 1024)
                : 0;
            const body = {
                model: config.llm.model,
                system: systemPrompt,
                messages: [{ role: 'user', content: userContent }],
                max_tokens: resolveProviderOutputBudget(requestedTokens, thinkingBudget, configuredMaxCompletionTokens),
                temperature: Number.isFinite(parsedTemp) ? parsedTemp : 0.3,
                stream: !useNonStreaming
            };
            if (thinkingBudget >= 1024) {
                body.thinking = {
                    type: 'enabled',
                    budget_tokens: thinkingBudget
                };
                delete body.temperature;
            }
            const data = useNonStreaming
                ? await this._fetch(url, headers, body, config.llm.timeout)
                : await this._fetchStream(url, headers, body, config.llm.timeout, 'anthropic', streamRequestOptions);
            const rawContent = Array.isArray(data.content)
                ? data.content
                    .filter(block => block && (block.type === 'text' || typeof block.text === 'string'))
                    .map(block => String(block.text || '').trim())
                    .filter(Boolean)
                    .join('\n\n')
                : '';
            const content = this._ensureNonEmptyText(rawContent, data, 'Anthropic');
            return {
                content,
                usage: data.usage || {},
                streamMeta: useNonStreaming
                    ? this._buildDirectResponseMeta('anthropic')
                    : this._extractStreamMeta(data)
            };
        }
    }

    class GeminiProvider extends BaseProvider {
        async callLLM(config, systemPrompt, userContent, options) {
            this._checkKey(config.llm.key);
            const useNonStreaming = this._shouldUseNonStreaming(options);
            const streamRequestOptions = {
                disableNonStreamRecovery: options?.disableNonStreamRecovery === true
            };
            const model = String(config.llm.model || '').trim();
            const url = useNonStreaming
                ? normalizeGeminiApiEndpoint(config.llm.url, model, 'generateContent')
                : appendQueryParam(normalizeGeminiApiEndpoint(config.llm.url, model, 'streamGenerateContent'), 'alt', 'sse');
            this._checkUrl(url);
            const isThinkingModel = /gemini-(3|2\.5)/i.test(model);
            const requestedTokens = options.maxTokens || 1000;
            const configuredMaxCompletionTokens = Math.max(0, parseInt(config.llm.maxCompletionTokens, 10) || 0);
            const thinkingBudget = isThinkingModel && (config.llm.reasoningBudgetTokens || 0) > 0
                ? Math.max(0, parseInt(config.llm.reasoningBudgetTokens, 10) || 0)
                : 0;
            const maxOutputTokens = isThinkingModel
                ? resolveProviderOutputBudget(requestedTokens, thinkingBudget, configuredMaxCompletionTokens || requestedTokens)
                : requestedTokens;
            const parsedTemp = Number(config.llm.temp);
            const body = {
                contents: [{ role: "user", parts: [{ text: userContent }] }],
                generationConfig: {
                    temperature: Number.isFinite(parsedTemp) ? parsedTemp : 0.3,
                    maxOutputTokens: maxOutputTokens
                }
            };
            if (systemPrompt) {
                body.systemInstruction = { parts: [{ text: systemPrompt }] };
            }
            if (isThinkingModel) {
                body.generationConfig.thinkingConfig = { includeThoughts: false };
                if (thinkingBudget > 0) {
                    body.generationConfig.thinkingConfig.thinkingBudget = thinkingBudget;
                }
            }
            stripGemini3DeprecatedRequestFields(body, model);
            const data = useNonStreaming
                ? await this._fetch(url, { 'Content-Type': 'application/json', 'x-goog-api-key': config.llm.key }, body, config.llm.timeout)
                : await this._fetchStream(url, { 'Content-Type': 'application/json', 'x-goog-api-key': config.llm.key }, body, config.llm.timeout, 'gemini', streamRequestOptions);
            const content = this._ensureNonEmptyText(this._extractTextParts(data.candidates?.[0]?.content), data, 'Gemini');
            return {
                content,
                usage: data.usageMetadata || data.usage || {},
                streamMeta: useNonStreaming
                    ? this._buildDirectResponseMeta('gemini')
                    : this._extractStreamMeta(data)
            };
        }

        async getEmbedding(config, text) {
            this._checkKey(config.embed.key);
            const url = normalizeGeminiApiEndpoint(config.embed.url, config.embed.model, 'embedContent');
            this._checkUrl(url, 'Embedding API URL');
            const body = {
                model: `models/${config.embed.model}`,
                content: { parts: [{ text: text }] }
            };
            const data = await this._fetch(url, { 'Content-Type': 'application/json', 'x-goog-api-key': config.embed.key }, body, config.embed.timeout);
            return data?.embedding?.values;
        }
    }

    class OllamaCloudProvider extends BaseProvider {
        async callLLM(config, systemPrompt, userContent, options) {
            const provider = String(config?.llm?.provider || 'ollama_cloud').toLowerCase();
            if (provider !== 'ollama') {
                this._checkKey(config.llm.key);
            }
            const useNonStreaming = this._shouldUseNonStreaming(options);
            const streamRequestOptions = {
                disableNonStreamRecovery: options?.disableNonStreamRecovery === true
            };
            const resolvedBaseUrl = resolveProviderBaseUrl(provider, config.llm.url, 'llm');
            const url = normalizeOllamaApiEndpoint(resolvedBaseUrl, 'chat');
            const useOpenAICompatibleEndpoint = isOpenAICompatibleOllamaChatEndpoint(url);
            const requestedTokens = Math.max(1, parseInt(options?.maxTokens, 10) || 1000);
            const configuredMaxCompletionTokens = Math.max(0, parseInt(config.llm.maxCompletionTokens, 10) || 0);
            const numPredict = Math.max(1, Math.min(
                configuredMaxCompletionTokens || requestedTokens,
                requestedTokens
            ));
            const messages = [];
            if (String(systemPrompt || '').trim()) {
                messages.push({ role: 'system', content: systemPrompt });
            }
            messages.push({ role: 'user', content: userContent });
            const body = useOpenAICompatibleEndpoint
                ? {
                    model: String(config.llm.model || '').trim(),
                    messages,
                    temperature: Number(config.llm.temp ?? 0.3),
                    max_tokens: numPredict,
                    stream: !useNonStreaming
                }
                : {
                    model: String(config.llm.model || '').trim(),
                    messages,
                    stream: !useNonStreaming,
                    options: {
                        temperature: Number(config.llm.temp ?? 0.3),
                        num_predict: numPredict
                    }
                };
            const headers = {
                'Content-Type': 'application/json'
            };
            if (String(config?.llm?.key || '').trim()) {
                headers.Authorization = `Bearer ${config.llm.key}`;
            }
            const streamProvider = useOpenAICompatibleEndpoint ? 'openai' : 'ollama';
            const data = useNonStreaming
                ? await this._fetch(url, headers, body, config.llm.timeout)
                : await this._fetchStream(url, headers, body, config.llm.timeout, streamProvider, streamRequestOptions);
            const content = this._ensureNonEmptyText(
                useOpenAICompatibleEndpoint ? this._extractOpenAIResponseText(data) : this._extractOllamaResponseText(data),
                data,
                'Ollama Cloud'
            );
            return {
                content,
                usage: useOpenAICompatibleEndpoint ? (data?.usage || this._normalizeOllamaUsage(data)) : this._normalizeOllamaUsage(data),
                streamMeta: useNonStreaming
                    ? this._buildDirectResponseMeta('ollama')
                    : {
                        ...(this._extractStreamMeta(data) || {}),
                        provider: 'ollama'
                    }
            };
        }

        async getEmbedding(config, text) {
            const baseUrl = resolveProviderBaseUrl(config?.embed?.provider || 'ollama', config?.embed?.url, 'embed') || 'http://127.0.0.1:11434';
            const headers = { 'Content-Type': 'application/json' };
            if (String(config?.embed?.key || '').trim() && !isProbablyLocalNetworkUrl(baseUrl)) {
                headers.Authorization = `Bearer ${String(config.embed.key).trim()}`;
            }
            const embedUrl = joinProviderEndpoint(baseUrl.replace(/\/api\/(?:embeddings|embed|chat|generate)$/i, ''), '/api/embed');
            try {
                const data = await this._fetch(embedUrl, headers, {
                    model: String(config?.embed?.model || '').trim() || 'nomic-embed-text',
                    input: text
                }, config?.embed?.timeout || 30000);
                if (Array.isArray(data?.embeddings?.[0])) return data.embeddings[0];
                if (Array.isArray(data?.embedding)) return data.embedding;
            } catch (err) {
                if (Number(err?.status) === 404) {
                    const legacyUrl = joinProviderEndpoint(baseUrl.replace(/\/api\/(?:embeddings|embed|chat|generate)$/i, ''), '/api/embeddings');
                    const legacy = await this._fetch(legacyUrl, headers, {
                        model: String(config?.embed?.model || '').trim() || 'nomic-embed-text',
                        prompt: text
                    }, config?.embed?.timeout || 30000);
                    return legacy?.embedding || legacy?.embeddings?.[0];
                }
                throw err;
            }
            return null;
        }
    }

    class VertexAIProvider extends BaseProvider {
        static _tokenCache = new Map();

        static _str2ab(privateKey) {
            const binaryString = atob(String(privateKey || '').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\\n|\s+/g, ''));
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
            return bytes.buffer;
        }

        static _base64url(source) {
            let binary = '';
            for (let i = 0; i < source.length; i++) {
                binary += String.fromCharCode(source[i]);
            }
            return btoa(binary)
                .replace(/=+$/, '')
                .replace(/\+/g, '-')
                .replace(/\//g, '_');
        }

        static async _generateAccessToken(clientEmail, privateKey) {
            const now = Math.floor(Date.now() / 1000);
            const header = { alg: 'RS256', typ: 'JWT' };
            const claimSet = {
                iss: clientEmail,
                scope: 'https://www.googleapis.com/auth/cloud-platform',
                aud: 'https://oauth2.googleapis.com/token',
                exp: now + 3600,
                iat: now
            };
            const encodedHeader = VertexAIProvider._base64url(new TextEncoder().encode(JSON.stringify(header)));
            const encodedClaimSet = VertexAIProvider._base64url(new TextEncoder().encode(JSON.stringify(claimSet)));
            const key = await crypto.subtle.importKey(
                'pkcs8',
                VertexAIProvider._str2ab(privateKey),
                { name: 'RSASSA-PKCS1-v1_5', hash: { name: 'SHA-256' } },
                false,
                ['sign']
            );
            const signature = await crypto.subtle.sign(
                'RSASSA-PKCS1-v1_5',
                key,
                new TextEncoder().encode(`${encodedHeader}.${encodedClaimSet}`)
            );
            const jwt = `${encodedHeader}.${encodedClaimSet}.${VertexAIProvider._base64url(new Uint8Array(signature))}`;
            const requester = new BaseProvider();
            const response = await requester._fetchRaw('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`
            }, 15000);
            if (!response?.ok) {
                const errText = await response?.text?.().catch(() => String(response?.status || 'Unknown')) || 'No response';
                throw new Error(`Failed to get Vertex AI access token: ${errText}`);
            }
            const data = await response.json();
            if (!data?.access_token) throw new Error('No access token in Vertex AI token response');
            return data.access_token;
        }

        static async _getAccessToken(rawKey) {
            const trimmed = String(rawKey || '').trim();
            const cacheKey = TokenizerEngine.simpleHash(trimmed);
            const cached = VertexAIProvider._tokenCache.get(cacheKey);
            if (cached?.token && Date.now() < cached.expiry) return cached.token;
            let clientEmail = '';
            let privateKey = '';
            try {
                const credentials = JSON.parse(trimmed);
                clientEmail = credentials.client_email;
                privateKey = credentials.private_key;
            } catch {
                throw new Error('Vertex AI Key must be a JSON service account credential. e.g. {"client_email":"...","private_key":"..."}');
            }
            if (!clientEmail || !privateKey) {
                throw new Error('Vertex AI credentials missing client_email or private_key');
            }
            const token = await VertexAIProvider._generateAccessToken(clientEmail, privateKey);
            VertexAIProvider._tokenCache.set(cacheKey, { token, expiry: Date.now() + 3500 * 1000 });
            return token;
        }

        async callLLM(config, systemPrompt, userContent, options) {
            this._checkKey(config.llm.key);
            const useNonStreaming = this._shouldUseNonStreaming(options);
            const streamRequestOptions = {
                disableNonStreamRecovery: options?.disableNonStreamRecovery === true
            };
            const baseUrl = String(config.llm.url || '').trim().replace(/\/+$/, '');
            this._checkUrl(baseUrl);
            const model = String(config.llm.model || '').trim();
            const accessToken = await VertexAIProvider._getAccessToken(config.llm.key);
            const isThinkingModel = /gemini-(3|2\.5)/i.test(model);
            const requestedTokens = options.maxTokens || 1000;
            const configuredMaxCompletionTokens = Math.max(0, parseInt(config.llm.maxCompletionTokens, 10) || 0);
            const maxOutputTokens = isThinkingModel
                ? Math.max(requestedTokens, configuredMaxCompletionTokens || 8192)
                : requestedTokens;
            const parsedTemp = Number(config.llm.temp);
            const body = {
                contents: [{ role: "user", parts: [{ text: userContent }] }],
                generationConfig: { temperature: Number.isFinite(parsedTemp) ? parsedTemp : 0.3, maxOutputTokens: maxOutputTokens }
            };
            if (systemPrompt) {
                body.systemInstruction = { parts: [{ text: systemPrompt }] };
            }
            if (isThinkingModel) {
                body.generationConfig.thinkingConfig = { includeThoughts: false };
                if ((config.llm.reasoningBudgetTokens || 0) > 0) {
                    body.generationConfig.thinkingConfig.thinkingBudget = Math.max(0, parseInt(config.llm.reasoningBudgetTokens, 10) || 0);
                }
            }
            const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` };
            const resolveVertexEndpoint = (action) => {
                if (baseUrl.includes(':generateContent') || baseUrl.includes(':streamGenerateContent')) {
                    return baseUrl.replace(/:(stream)?[Gg]enerateContent$/, `:${action}`);
                }
                if (/\/models\/[^/]+$/i.test(baseUrl)) return `${baseUrl}:${action}`;
                if (/\/models$/i.test(baseUrl)) return `${baseUrl}/${model}:${action}`;
                return `${baseUrl}/models/${model}:${action}`;
            };
            const url = useNonStreaming
                ? resolveVertexEndpoint('generateContent')
                : appendQueryParam(resolveVertexEndpoint('streamGenerateContent'), 'alt', 'sse');
            const data = useNonStreaming
                ? await this._fetch(url, headers, body, config.llm.timeout)
                : await this._fetchStream(url, headers, body, config.llm.timeout, 'gemini', streamRequestOptions);
            const content = this._ensureNonEmptyText(this._extractTextParts(data.candidates?.[0]?.content), data, 'Vertex AI');
            return {
                content,
                usage: data.usageMetadata || data.usage || {},
                streamMeta: useNonStreaming
                    ? this._buildDirectResponseMeta('vertex')
                    : this._extractStreamMeta(data)
            };
        }

        async getEmbedding(config, text) {
            this._checkKey(config.embed.key);
            this._checkUrl(config.embed.url, 'Embedding API URL');
            const accessToken = await VertexAIProvider._getAccessToken(config.embed.key);
            const body = {
                instances: [{ content: text }],
                parameters: { autoTruncate: true }
            };
            const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` };
            const data = await this._fetch(config.embed.url, headers, body, config.embed.timeout);
            return data?.predictions?.[0]?.embeddings?.values
                || data?.embedding?.values
                || data?.embeddings?.[0]?.values;
        }
    }

    class RisuAuxiliaryProvider extends BaseProvider {
        async callLLM(config, systemPrompt, userContent, options = {}) {
            const api = resolveRisuRunLlmApi();
            if (!api || typeof api.runLLMModel !== 'function') {
                throw new LIBRAError('현재 호스트 환경에서 risuai.runLLMModel을 사용할 수 없습니다.', 'RISUAI_RUNLLM_UNAVAILABLE');
            }
            const llmCfg = config?.llm || {};
            const mode = resolveRisuLlmMode(llmCfg, options);
            const staticModel = String(options?.staticModel ?? llmCfg.risuStaticModel ?? '').trim();
            const allowPlugins = options?.allowPlugins !== undefined ? Boolean(options.allowPlugins) : Boolean(llmCfg.allowPlugins);
            const baseTimeoutMs = clampNumber(llmCfg.timeout, 5000, 300000, 60000);
            const timeoutMs = options?.timeoutMs !== undefined
                ? clampNumber(options.timeoutMs, 10, 300000, baseTimeoutMs)
                : baseTimeoutMs;
            return enqueueRisuAuxiliaryCall(async () => {
                const messages = [];
                if (String(systemPrompt || '').trim()) {
                    messages.push({ role: 'system', content: String(systemPrompt) });
                }
                messages.push({ role: 'user', content: String(userContent || '') });
                const payload = { messages, mode, allowPlugins };
                if (staticModel) payload.staticModel = staticModel;
                const untrack = trackRisuAuxCall(systemPrompt, userContent);
                try {
                    const res = await withTimeout(
                        Promise.resolve().then(() => api.runLLMModel(payload)),
                        timeoutMs,
                        'RisuAI 보조 모델 호출 시간 초과'
                    );
                    const content = await extractRisuLlmText(res);
                    const verifiedContent = this._ensureNonEmptyText(content, res, 'RisuAI 보조 모델');
                    return {
                        content: verifiedContent,
                        usage: res?.usage || {},
                        streamMeta: this._buildDirectResponseMeta('risuai_aux', `risuai-${mode}`)
                    };
                } finally {
                    untrack();
                }
            });
        }
    }

    const AutoProvider = (() => {
        const openaiCompat = new OpenAIProvider();
        const anthropicProv = new AnthropicProvider();
        const geminiProv = new GeminiProvider();
        const ollamaProv = new OllamaCloudProvider();
        const vertexProv = new VertexAIProvider();
        const risuAuxProv = new RisuAuxiliaryProvider();
        const providers = {
            openai: openaiCompat,
            anthropic: anthropicProv,
            claude: anthropicProv,
            gemini: geminiProv,
            ollama_cloud: ollamaProv,
            ollama: ollamaProv,
            lmstudio: openaiCompat,
            nanogpt: openaiCompat,
            vertex: vertexProv,
            'vertex-openai': vertexProv,
            risuai_aux: risuAuxProv,
            openrouter: openaiCompat,
            copilot: openaiCompat,
            voyageai: openaiCompat,
            cohere: openaiCompat,
            jina: openaiCompat,
            mistral: openaiCompat,
            custom: openaiCompat
        };
        for (const key of Object.keys(DIRECT_LLM_PROVIDER_REGISTRY)) {
            if (!providers[key]) providers[key] = openaiCompat;
        }

        return {
            get: (name) => providers[canonicalProvider(name || 'openai')] || openaiCompat
        };
    })();
    const TokenizerEngine = (() => {
        const simpleHash = (s) => {
            let h = 0;
            for (let i = 0; i < (s || "").length; i++) {
                h = Math.imul(31, h) ^ s.charCodeAt(i) | 0;
            }
            return h;
        };

        const getSafeMapKey = (text) => {
            const t = text || "";
            return `${simpleHash(t)}_${t.slice(0, 8)}_${t.slice(-4)}`;
        };

        const tokenize = (t) =>
            (t || "").toLowerCase()
                .replace(/[^\w가-힣\s]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length > 1);

        const getIndexKey = (text) => {
            const tokens = tokenize(text);
            const textLen = text.length;
            let combined;
            if (tokens.length <= 8) {
                combined = tokens.join("_");
            } else {
                combined = [...tokens.slice(0, 5), ...tokens.slice(-3)].join("_");
            }
            return simpleHash(`${combined}_${textLen}`);
        };

        const estimateTokens = (text, type = 'simple') => {
            if (!text) return 0;
            const cjkCount = (text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f\uac00-\ud7af]/g) || []).length;
            const nonCjk = text.length - cjkCount;
            const ratio = type === 'gpt4' ? 0.45 : 0.55;
            return Math.ceil(nonCjk * ratio + cjkCount * 1.8) + (text.match(/\s/g) || []).length;
        };

        return { simpleHash, tokenize, getIndexKey, getSafeMapKey, estimateTokens };
    })();
    const EmbeddingQueue = (() => {
        const q = [];
        const MAX_CONCURRENT = 2;
        let active = 0;

        const run = () => {
            while (q.length > 0 && active < MAX_CONCURRENT) {
                active++;
                const { task, resolve, reject } = q.shift();
                task().then(resolve, reject).finally(() => {
                    active--;
                    run();
                });
            }
        };

        return {
            enqueue: (task) => new Promise((res, rej) => {
                q.push({ task, resolve: res, reject: rej });
                run();
            }),
            get queueLength() { return q.length; },
            get activeCount() { return active; }
        };
    })();
    const getLLMProfileConfig = (config, profile = 'primary') => {
        const baseConfig = config || {};
        const primary = baseConfig.llm || {};
        const aux = (baseConfig.auxLlm && baseConfig.auxLlm.enabled) ? baseConfig.auxLlm : {};
        const wantsAux = String(profile || 'primary').toLowerCase() === 'aux';
        const auxProvider = aux.provider || primary.provider || 'openai';
        const auxEffectiveKey = String(aux.key || (canonicalProvider(auxProvider) === canonicalProvider(primary.provider) ? primary.key : '') || '').trim();
        const hasAux = Boolean(baseConfig.auxLlm?.enabled) && (providerAllowsEmptyKey(auxProvider) || !!auxEffectiveKey);
        const selected = wantsAux && hasAux
            ? {
                ...primary,
                ...aux,
                provider: auxProvider,
                url: aux.url || (canonicalProvider(auxProvider) === canonicalProvider(primary.provider) ? primary.url : ''),
                key: auxEffectiveKey,
                model: aux.model || primary.model
            }
            : primary;
        return {
            config: { ...baseConfig, llm: { ...selected } },
            profile: wantsAux && hasAux ? 'aux' : 'primary'
        };
    };
    const isLLMProfileConfigured = (config, profile = 'primary') => {
        if (!config?.useLLM) return false;
        const resolved = getLLMProfileConfig(config, profile);
        return isProviderConfigReady(resolved?.config?.llm);
    };
    const areLLMProfileRoutesEquivalent = (config, leftProfile = 'primary', rightProfile = 'aux') => {
        const left = getLLMProfileConfig(config, leftProfile);
        const right = getLLMProfileConfig(config, rightProfile);
        return buildLLMRouteFingerprint(left?.config?.llm) === buildLLMRouteFingerprint(right?.config?.llm);
    };
    const describeDualLLMTopology = (config = null) => {
        const snapshot = buildDualLLMTopologySnapshot(config);
        return {
            ...snapshot,
            label: snapshot.distinctAux
                ? 'dual-distinct'
                : snapshot.transportLaneSplit
                    ? 'dual-lanes'
                : snapshot.auxConfigured
                    ? 'dual-shared'
                    : (snapshot.primaryConfigured ? 'single-primary' : 'disabled')
        };
    };
    const resolveAuxExecutionPlan = (config = null, options = {}) => {
        const activeConfig = config && typeof config === 'object' ? config : {};
        const reason = String(options?.reason || '').trim() || 'aux-task';
        const topology = describeDualLLMTopology(activeConfig);
        const reliabilityGate = (options?.reliabilityGate && typeof options.reliabilityGate === 'object')
            ? options.reliabilityGate
            : ReliabilityGate.handleFailures([], activeConfig, { reason });
        const allowShared = options?.allowShared === true || options?.force === true;
        const allowPrimaryFallback = options?.allowPrimaryFallback === true;
        const respectReliability = options?.respectReliability !== false;
        if (!activeConfig?.useLLM) {
            return { enabled: false, profile: 'primary', reason: 'llm-disabled', topology, reliabilityGate };
        }
        if (respectReliability && reliabilityGate?.skipAuxPlanner) {
            return { enabled: false, profile: 'aux', reason: 'reliability-guard', topology, reliabilityGate };
        }
        if (topology.distinctAux) {
            return { enabled: true, profile: 'aux', reason: 'distinct-aux', topology, reliabilityGate };
        }
        if (topology.transportLaneSplit) {
            return { enabled: true, profile: 'aux', reason: 'shared-backend-split-lanes', topology, reliabilityGate };
        }
        if (topology.auxConfigured && allowShared) {
            return { enabled: true, profile: 'aux', reason: 'shared-aux', topology, reliabilityGate };
        }
        if (topology.auxConfigured) {
            return { enabled: false, profile: 'aux', reason: 'shared-route', topology, reliabilityGate };
        }
        if (allowPrimaryFallback && topology.primaryConfigured) {
            return { enabled: true, profile: 'primary', reason: 'primary-fallback', fallback: true, topology, reliabilityGate };
        }
        return { enabled: false, profile: 'aux', reason: 'aux-unavailable', topology, reliabilityGate };
    };
    const resolveStreamingFallbackProfilePlan = (config = null, options = {}) => {
        const activeConfig = config && typeof config === 'object' ? config : {};
        const topology = describeDualLLMTopology(activeConfig);
        const sourceProfile = String(options?.profile || options?.sourceProfile || 'primary').trim().toLowerCase() === 'aux'
            ? 'aux'
            : 'primary';
        const requestedMode = String(options?.streamingMode || '').trim().toLowerCase();
        const nonstreamRequested = options?.forceNonStreaming === true || requestedMode === 'nonstream';
        if (options?.allowStreamingProfileFallback === false) {
            return { enabled: false, profile: 'aux', reason: 'disabled', topology };
        }
        if (!nonstreamRequested) {
            return { enabled: false, profile: 'aux', reason: 'not-nonstream', topology };
        }
        if (sourceProfile !== 'primary') {
            return { enabled: false, profile: 'aux', reason: 'source-not-primary', topology };
        }
        if (!topology.auxConfigured) {
            return { enabled: false, profile: 'aux', reason: 'aux-unavailable', topology };
        }
        if (!topology.distinctAux && !topology.transportLaneSplit) {
            return { enabled: false, profile: 'aux', reason: 'shared-route', topology };
        }
        return {
            enabled: true,
            profile: 'aux',
            reason: topology.distinctAux ? 'distinct-aux-stream-fallback' : 'shared-backend-stream-lane-fallback',
            topology
        };
    };
    const enforceLibraProfileStreamingMode = (profile = 'primary', options = {}) => {
        const normalizedProfile = String(profile || 'primary').trim().toLowerCase() === 'aux'
            ? 'aux'
            : 'primary';
        const nextOptions = {
            ...options,
            profile: normalizedProfile
        };
        if (options?.respectExplicitStreaming === true || options?.reason === 'connection-test') {
            const explicitNonStream = options?.forceNonStreaming === true || String(options?.streamingMode || '').toLowerCase() === 'nonstream';
            nextOptions.forceNonStreaming = explicitNonStream;
            nextOptions.streamingMode = explicitNonStream ? 'nonstream' : 'stream';
            return {
                profile: normalizedProfile,
                mode: nextOptions.streamingMode,
                reason: 'explicit-streaming-preserved',
                options: nextOptions
            };
        }
        if (normalizedProfile === 'aux') {
            nextOptions.forceNonStreaming = false;
            nextOptions.streamingMode = 'stream';
            nextOptions.disableNonStreamRecovery = true;
            return {
                profile: normalizedProfile,
                mode: 'stream',
                reason: 'profile-aux-fixed-stream',
                options: nextOptions
            };
        }
        nextOptions.forceNonStreaming = true;
        nextOptions.streamingMode = 'nonstream';
        return {
            profile: normalizedProfile,
            mode: 'nonstream',
            reason: 'profile-primary-fixed-nonstream',
            options: nextOptions
        };
    };
    const RECENT_LLM_STREAM_META_LIMIT = 24;
    const hashRecentLLMStreamText = (value = '') => {
        const text = String(value || '').trim();
        if (!text) return '';
        let hash = 0;
        for (let index = 0; index < text.length; index += 1) {
            hash = ((hash << 5) - hash) + text.charCodeAt(index);
            hash |= 0;
        }
        return `${text.length}:${Math.abs(hash)}`;
    };
    const buildRecentLLMStreamMetaKeys = (text = '') => {
        const raw = String(text || '');
        const variants = [
            raw,
            Utils.sanitizeForLibra(raw, { preserveDisplayTags: true }),
            Utils.getNarrativeComparableText(raw, 'ai')
        ];
        return Array.from(new Set(
            variants
                .map(item => hashRecentLLMStreamText(item))
                .filter(Boolean)
        ));
    };
    const RecentLLMStreamMetaCache = (() => {
        const entries = [];
        const prune = () => {
            if (entries.length <= RECENT_LLM_STREAM_META_LIMIT) return;
            entries.splice(RECENT_LLM_STREAM_META_LIMIT);
        };
        return {
            remember(text = '', meta = null) {
                if (!meta || typeof meta !== 'object') return;
                const keys = buildRecentLLMStreamMetaKeys(text);
                if (!keys.length) return;
                const snapshot = {
                    provider: String(meta?.provider || '').trim().toLowerCase(),
                    streamIncomplete: meta?.streamIncomplete === true,
                    recoveredByNonStream: meta?.recoveredByNonStream === true,
                    fallbackFailed: meta?.fallbackFailed === true,
                    sawDoneMarker: meta?.sawDoneMarker === true,
                    sawTerminalSignal: meta?.sawTerminalSignal === true,
                    finishReason: String(meta?.finishReason || '').trim(),
                    fallbackReason: String(meta?.fallbackReason || '').trim()
                };
                for (const key of keys) {
                    const existingIndex = entries.findIndex(entry => entry?.key === key);
                    if (existingIndex >= 0) entries.splice(existingIndex, 1);
                    entries.unshift({
                        key,
                        meta: snapshot,
                        at: Date.now()
                    });
                }
                prune();
            },
            find(text = '') {
                const keys = buildRecentLLMStreamMetaKeys(text);
                for (const key of keys) {
                    const match = entries.find(entry => entry?.key === key && entry?.meta);
                    if (match?.meta) return { ...match.meta };
                }
                return null;
            }
        };
    })();
    const normalizeLibraLlmPhaseKey = (value = '') => String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[_\-\s]+/g, '');
    const NON_STREAM_LIBRA_LLM_PHASES = new Set([
        'beforerequest',
        'beforerequestresponse',
        'afterrequest'
    ]);
    const resolveLibraLlmStreamingMode = (options = {}) => {
        const requestedMode = String(options?.streamingMode || '').trim().toLowerCase();
        if (requestedMode === 'stream') {
            return { forceNonStreaming: false, reason: 'explicit-stream', phase: '', hookPhase: '', capturePhase: '' };
        }
        if (requestedMode === 'nonstream' || options?.forceNonStreaming === true) {
            return {
                forceNonStreaming: true,
                reason: requestedMode === 'nonstream' ? 'explicit-nonstream' : 'force-nonstream-flag',
                phase: String(options?.phase || '').trim(),
                hookPhase: String(options?.hookPhase || '').trim(),
                capturePhase: String(options?.capturePhase || '').trim()
            };
        }
        const activeExecution = getActiveExtensionExecutionContext() || {};
        const phase = String(options?.phase || '').trim();
        const hookPhase = String(options?.hookPhase || activeExecution?.hookPhase || '').trim();
        const capturePhase = String(options?.capturePhase || activeExecution?.capturePhase || '').trim();
        const normalizedCandidates = [
            normalizeLibraLlmPhaseKey(phase),
            normalizeLibraLlmPhaseKey(hookPhase),
            normalizeLibraLlmPhaseKey(capturePhase)
        ].filter(Boolean);
        const matched = normalizedCandidates.find(candidate => NON_STREAM_LIBRA_LLM_PHASES.has(candidate)) || '';
        return {
            forceNonStreaming: !!matched,
            reason: matched ? `phase-${matched}` : '',
            phase,
            hookPhase,
            capturePhase
        };
    };
    const LLM_MODE_FAILURE_LIMIT = 10;
    const LLM_MODE_COOLDOWN_MS = 180000;
    const normalizeLibraLlmAttemptMode = (value = '') => String(value || '').trim().toLowerCase() === 'stream'
        ? 'stream'
        : 'nonstream';
    const LLMModeFailureTracker = (() => {
        const buildEntry = (mode = 'nonstream', routeFingerprint = '') => ({
            mode: normalizeLibraLlmAttemptMode(mode),
            count: 0,
            limit: LLM_MODE_FAILURE_LIMIT,
            routeFingerprint: String(routeFingerprint || '').trim(),
            lastError: '',
            suspendedAt: 0,
            updatedAt: 0
        });
        const state = {
            stream: buildEntry('stream'),
            nonstream: buildEntry('nonstream')
        };
        const summarizeError = (error = null) => String(error?.message || error || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220);
        const ensureEntry = (mode = 'nonstream', routeFingerprint = '') => {
            const normalizedMode = normalizeLibraLlmAttemptMode(mode);
            const normalizedRoute = String(routeFingerprint || '').trim();
            const current = state[normalizedMode] || buildEntry(normalizedMode);
            if (current.routeFingerprint !== normalizedRoute) {
                state[normalizedMode] = buildEntry(normalizedMode, normalizedRoute);
            } else if (!current.routeFingerprint && normalizedRoute) {
                current.routeFingerprint = normalizedRoute;
            }
            return state[normalizedMode];
        };
        return Object.freeze({
            getState(mode = '', routeFingerprint = '') {
                if (!String(mode || '').trim()) {
                    return {
                        stream: { ...state.stream },
                        nonstream: { ...state.nonstream }
                    };
                }
                return { ...ensureEntry(mode, routeFingerprint) };
            },
            isSuspended(mode = 'nonstream', routeFingerprint = '') {
                const entry = ensureEntry(mode, routeFingerprint);
                if (Number(entry.count || 0) < Number(entry.limit || LLM_MODE_FAILURE_LIMIT)) {
                    return false;
                }
                if (entry.suspendedAt && (Date.now() - Number(entry.suspendedAt)) >= LLM_MODE_COOLDOWN_MS) {
                    const normalizedMode = normalizeLibraLlmAttemptMode(mode);
                    state[normalizedMode] = buildEntry(normalizedMode, entry.routeFingerprint);
                    return false;
                }
                return true;
            },
            reportFailure(mode = 'nonstream', routeFingerprint = '', error = null) {
                const entry = ensureEntry(mode, routeFingerprint);
                entry.count = Math.min(
                    Number(entry.limit || LLM_MODE_FAILURE_LIMIT),
                    Math.max(0, Number(entry.count || 0)) + 1
                );
                entry.lastError = summarizeError(error);
                entry.updatedAt = Date.now();
                if (entry.count >= entry.limit && !entry.suspendedAt) {
                    entry.suspendedAt = entry.updatedAt;
                }
                return { ...entry };
            },
            reportSuccess(mode = 'nonstream', routeFingerprint = '') {
                const normalizedMode = normalizeLibraLlmAttemptMode(mode);
                const normalizedRoute = String(routeFingerprint || '').trim();
                state[normalizedMode] = buildEntry(normalizedMode, normalizedRoute);
                state[normalizedMode].updatedAt = Date.now();
                return { ...state[normalizedMode] };
            },
            clear(mode = '') {
                if (!String(mode || '').trim()) {
                    state.stream = buildEntry('stream');
                    state.nonstream = buildEntry('nonstream');
                    return 2;
                }
                const normalizedMode = normalizeLibraLlmAttemptMode(mode);
                state[normalizedMode] = buildEntry(normalizedMode);
                return 1;
            }
        });
    })();
    const attachLibraLlmModeFailureMeta = (target, meta = {}) => {
        if (!target || (typeof target !== 'object' && typeof target !== 'function')) return target;
        const snapshot = {
            mode: normalizeLibraLlmAttemptMode(meta?.mode || 'nonstream'),
            count: Math.max(0, Number(meta?.count || 0)),
            limit: Math.max(1, Number(meta?.limit || LLM_MODE_FAILURE_LIMIT)),
            suspended: meta?.suspended === true,
            routeFingerprint: String(meta?.routeFingerprint || '').trim(),
            provider: String(meta?.provider || '').trim().toLowerCase(),
            profile: String(meta?.profile || '').trim().toLowerCase(),
            lastError: String(meta?.lastError || '').trim()
        };
        try {
            Object.defineProperty(target, '__libraModeFailure', {
                value: snapshot,
                enumerable: false,
                configurable: true,
                writable: true
            });
        } catch {
            target.__libraModeFailure = snapshot;
        }
        return target;
    };
    const LLMProvider = (() => {
        const call = async (config, systemPrompt, userContent, options = {}) => {
            const requestedProfile = String(options?.profile || 'primary').trim().toLowerCase() === 'aux' ? 'aux' : 'primary';
            const requestedResolved = getLLMProfileConfig(config, requestedProfile);
            const requestedConfig = requestedResolved.config;
            if (!requestedConfig.useLLM || !isProviderConfigReady(requestedConfig.llm)) {
                return { content: null, skipped: true, reason: 'LLM not configured' };
            }
            const governorApproval = NarrativeCacheKeeper?.approveLlmCall?.({
                ...options,
                config: requestedConfig,
                profile: requestedResolved.profile,
                currentTurn: MemoryState?.currentTurn || 0
            }) || { approved: true, domain: options?.domain || '', reason: options?.reason || '' };
            if (governorApproval.approved === false) {
                return {
                    content: null,
                    skipped: true,
                    reason: governorApproval.reason || 'llm_call_governor_denied',
                    domain: governorApproval.domain || options?.domain || ''
                };
            }

            try {
                const debugLabel = options.debugLabel || options.label || `${requestedResolved.profile}-generic`;
                const baseStreamingMode = resolveLibraLlmStreamingMode(options);
                const baseEffectiveOptions = {
                    ...options,
                    phase: options?.phase || baseStreamingMode.phase,
                    hookPhase: options?.hookPhase || baseStreamingMode.hookPhase,
                    capturePhase: options?.capturePhase || baseStreamingMode.capturePhase,
                    forceNonStreaming: baseStreamingMode.forceNonStreaming === true,
                    streamingMode: baseStreamingMode.forceNonStreaming === true
                        ? 'nonstream'
                        : (String(options?.streamingMode || '').trim().toLowerCase() || '')
                };
                const invokeAttempt = async (profile, overrideOptions = {}, attemptLabel = debugLabel) => {
                    const attemptResolved = getLLMProfileConfig(config, profile);
                    const attemptConfig = attemptResolved.config;
                    if (!attemptConfig.useLLM || !isProviderConfigReady(attemptConfig.llm)) {
                        throw new LIBRAError(`LLM profile not configured: ${attemptResolved.profile}`, 'LLM_NOT_CONFIGURED');
                    }
                    const providerName = attemptConfig.llm.provider || 'openai';
                    const provider = AutoProvider.get(providerName);
                    const mergedAttemptOptions = {
                        ...baseEffectiveOptions,
                        ...overrideOptions,
                        profile: attemptResolved.profile
                    };
                    const lockedStreaming = enforceLibraProfileStreamingMode(attemptResolved.profile, mergedAttemptOptions);
                    const rawAttemptOptions = lockedStreaming.options;
                    const attemptStreamingMode = resolveLibraLlmStreamingMode(rawAttemptOptions);
                    const attemptOptions = {
                        ...rawAttemptOptions,
                        phase: rawAttemptOptions?.phase || attemptStreamingMode.phase,
                        hookPhase: rawAttemptOptions?.hookPhase || attemptStreamingMode.hookPhase,
                        capturePhase: rawAttemptOptions?.capturePhase || attemptStreamingMode.capturePhase,
                        forceNonStreaming: attemptStreamingMode.forceNonStreaming === true,
                        streamingMode: attemptStreamingMode.forceNonStreaming === true
                            ? 'nonstream'
                            : (String(rawAttemptOptions?.streamingMode || '').trim().toLowerCase() || '')
                    };
                    const attemptMode = attemptOptions.forceNonStreaming === true ? 'nonstream' : 'stream';
                    const routeFingerprint = buildLLMRouteFingerprint(attemptConfig.llm);
                    const failureState = LLMModeFailureTracker.getState(attemptMode, routeFingerprint);
                    if (LLMModeFailureTracker.isSuspended(attemptMode, routeFingerprint)) {
                        throw attachLibraLlmModeFailureMeta(
                            new LIBRAError(`LLM ${attemptMode} lane suspended after ${failureState.count}/${failureState.limit} failures`, 'LLM_MODE_SUSPENDED'),
                            {
                                ...failureState,
                                mode: attemptMode,
                                suspended: true,
                                routeFingerprint,
                                provider: providerName,
                                profile: attemptResolved.profile
                            }
                        );
                    }
                    const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                    if (attemptConfig.debug) {
                        console.log(
                            `[LIBRA][LLM] start | label=${attemptLabel} | profile=${attemptResolved.profile} | provider=${providerName} | model=${attemptConfig.llm.model || ''} | url=${attemptConfig.llm.url || ''} | mode=${attemptOptions.forceNonStreaming ? 'nonstream' : 'stream'} | reason=${lockedStreaming.reason || attemptStreamingMode.reason || 'default'} | systemChars=${String(systemPrompt || '').length} | userChars=${String(userContent || '').length}`
                        );
                    }
                    let result = null;
                    try {
                        result = await provider.callLLM(attemptConfig, systemPrompt, userContent, attemptOptions);
                        LLMModeFailureTracker.reportSuccess(attemptMode, routeFingerprint);
                    } catch (attemptError) {
                        const nextFailure = LLMModeFailureTracker.reportFailure(attemptMode, routeFingerprint, attemptError);
                        throw attachLibraLlmModeFailureMeta(attemptError, {
                            ...nextFailure,
                            mode: attemptMode,
                            suspended: nextFailure.count >= nextFailure.limit,
                            routeFingerprint,
                            provider: providerName,
                            profile: attemptResolved.profile
                        });
                    }
                    const endAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                    return {
                        result,
                        resolved: attemptResolved,
                        activeConfig: attemptConfig,
                        providerName,
                        durationMs: Math.max(0, Math.round(endAt - startAt)),
                        debugLabel: attemptLabel
                    };
                };

                let attemptInfo = null;
                let fallbackMeta = null;
                let primaryAttemptError = null;
                try {
                    attemptInfo = await invokeAttempt(requestedProfile);
                } catch (initialError) {
                    primaryAttemptError = initialError;
                    const lockedFallbackSource = enforceLibraProfileStreamingMode(requestedProfile, baseEffectiveOptions);
                    const fallbackPlan = resolveStreamingFallbackProfilePlan(config, {
                        ...lockedFallbackSource.options,
                        profile: requestedProfile
                    });
                    if (!fallbackPlan.enabled) {
                        throw initialError;
                    }
                    if (requestedConfig.debug) {
                        console.warn(
                            `[LIBRA][LLM] nonstream attempt failed; retrying with streaming fallback | from=${requestedResolved.profile} | to=${fallbackPlan.profile} | reason=${fallbackPlan.reason} | error=${initialError?.message || initialError}`
                        );
                    }
                    fallbackMeta = {
                        used: true,
                        fromProfile: requestedResolved.profile,
                        toProfile: fallbackPlan.profile,
                        reason: fallbackPlan.reason
                    };
                    try {
                        attemptInfo = await invokeAttempt(
                            fallbackPlan.profile,
                            {
                                streamingMode: 'stream',
                                forceNonStreaming: false,
                                disableNonStreamRecovery: true,
                                streamFallbackSourceProfile: requestedResolved.profile,
                                streamFallbackReason: fallbackPlan.reason
                            },
                            `${debugLabel}:stream-fallback`
                        );
                    } catch (fallbackError) {
                        try {
                            Object.defineProperty(fallbackError, '__libraDualLlmFallback', {
                                value: {
                                    attempted: true,
                                    fromProfile: requestedResolved.profile,
                                    toProfile: fallbackPlan.profile,
                                    reason: fallbackPlan.reason,
                                    primaryError: initialError?.message || String(initialError)
                                },
                                enumerable: false,
                                configurable: true,
                                writable: true
                            });
                        } catch {
                            fallbackError.__libraDualLlmFallback = {
                                attempted: true,
                                fromProfile: requestedResolved.profile,
                                toProfile: fallbackPlan.profile,
                                reason: fallbackPlan.reason,
                                primaryError: initialError?.message || String(initialError)
                            };
                        }
                        throw fallbackError;
                    }
                }

                const result = attemptInfo?.result;
                if (result?.content && options?.stripThinkingTags === true) {
                    result.content = Utils.stripLLMThinkingTags(result.content).trim();
                }
                if (result?.content && result?.streamMeta && typeof result.streamMeta === 'object') {
                    RecentLLMStreamMetaCache.remember(result.content, result.streamMeta);
                }
                if (result && typeof result === 'object' && fallbackMeta?.used) {
                    try {
                        Object.defineProperty(result, '__libraDualLlmFallback', {
                            value: {
                                used: true,
                                fromProfile: fallbackMeta.fromProfile,
                                toProfile: fallbackMeta.toProfile,
                                reason: fallbackMeta.reason,
                                primaryError: primaryAttemptError?.message || String(primaryAttemptError || '')
                            },
                            enumerable: false,
                            configurable: true,
                            writable: true
                        });
                    } catch {
                        result.__libraDualLlmFallback = {
                            used: true,
                            fromProfile: fallbackMeta.fromProfile,
                            toProfile: fallbackMeta.toProfile,
                            reason: fallbackMeta.reason,
                            primaryError: primaryAttemptError?.message || String(primaryAttemptError || '')
                        };
                    }
                }
                try {
                    getActivityDashboardAPI()?.recordLLM?.(attemptInfo.resolved.profile, result?.usage || {}, {
                        label: attemptInfo.debugLabel,
                        stageLabel: attemptInfo.resolved.profile === 'aux' ? '보조 LLM 응답 처리 중' : '메인 LLM 응답 처리 중',
                        foreground: options?.dashboardForeground === true || (attemptInfo.resolved.profile !== 'aux' && options?.dashboardForeground !== false),
                        domain: governorApproval.domain || options?.domain || options?.reason || '',
                        reason: governorApproval.reason || options?.reason || options?.debugLabel || options?.label || ''
                    });
                } catch {}
                if (attemptInfo.activeConfig.debug) {
                    console.log(
                        `[LIBRA][LLM] success | label=${attemptInfo.debugLabel} | profile=${attemptInfo.resolved.profile} | provider=${attemptInfo.providerName} | duration=${attemptInfo.durationMs}ms | contentChars=${String(result?.content || '').length}`
                    );
                }
                return result;
            } catch (e) {
                if (requestedConfig.debug) {
                    const fallbackInfo = e?.__libraDualLlmFallback;
                    const modeFailureInfo = e?.__libraModeFailure;
                    console.warn(
                        `[LIBRA][LLM] fail | profile=${requestedResolved.profile} | provider=${requestedConfig.llm?.provider || 'openai'} | model=${requestedConfig.llm?.model || ''} | url=${requestedConfig.llm?.url || ''} | error=${e?.message || e}${fallbackInfo?.attempted ? ` | fallback=${fallbackInfo.fromProfile}->${fallbackInfo.toProfile} (${fallbackInfo.reason})` : ''}${modeFailureInfo ? ` | mode=${modeFailureInfo.mode} failures=${modeFailureInfo.count}/${modeFailureInfo.limit}${modeFailureInfo.suspended ? ' suspended' : ''}` : ''}`
                    );
                }
                try {
                    getActivityDashboardAPI()?.recordLLM?.(requestedResolved.profile, {}, {
                        failed: true,
                        label: options.debugLabel || options.label || `${requestedResolved.profile}-generic`,
                        stageLabel: `LLM 호출 실패: ${e?.message || e}`,
                        foreground: options?.dashboardForeground === true || (requestedResolved.profile !== 'aux' && options?.dashboardForeground !== false),
                        domain: governorApproval.domain || options?.domain || options?.reason || '',
                        reason: governorApproval.reason || options?.reason || options?.debugLabel || options?.label || ''
                    });
                    if (options?.dashboardForeground === true || (requestedResolved.profile !== 'aux' && options?.dashboardForeground !== false)) {
                        getActivityDashboardAPI()?.fail?.(`LLM 호출 실패: ${e?.message || e}`);
                    }
                } catch {}
                console.error('[LIBRA] LLM Provider Error:', e?.message || e);
                throw e;
            }
        };

        const ProviderModelCache = new Map();
        const PROVIDER_MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
        const BUILTIN_MODELS_CATALOG = Object.freeze({
            openai: { label: 'OpenAI', modelsPath: '/v1/models', modelsUrl: 'https://api.openai.com/v1/models' },
            claude: { label: 'Claude / Anthropic', modelsPath: '/v1/models', modelsUrl: 'https://api.anthropic.com/v1/models' },
            openrouter: { label: 'OpenRouter', modelsPath: '/v1/models', modelsUrl: 'https://openrouter.ai/api/v1/models' },
            gemini: { label: 'Gemini AI Studio', modelsPath: '/v1beta/models', modelsUrl: 'https://generativelanguage.googleapis.com/v1beta/models' },
            ollama_cloud: { label: 'Ollama Cloud', modelsPath: '/v1/models', modelsUrl: 'https://ollama.com/v1/models' },
            ollama: { label: 'Ollama Local', modelsPath: '/api/tags', modelsUrl: 'http://127.0.0.1:11434/api/tags' },
            lmstudio: { label: 'LM Studio', modelsPath: '/v1/models', modelsUrl: 'http://127.0.0.1:1234/v1/models' },
            nanogpt: { label: 'NanoGPT', modelsPath: '/v1/models', modelsUrl: 'https://nano-gpt.com/api/v1/models' }
        });
        const listProviderModels = async (preset = {}, options = {}) => {
            const p = canonicalProvider(preset?.provider || 'openai');
            const key = String(preset?.key || '').trim();
            const rawUrl = String(preset?.url || '').trim();
            const directUrl = resolveDirectProviderEndpoint(p, rawUrl, 'models');
            const builtin = BUILTIN_MODELS_CATALOG[p];
            const modelsUrl = directUrl || (builtin ? (rawUrl ? joinProviderEndpoint(rawUrl.replace(/\/api\/(?:chat|generate|embed|embeddings)$/i, ''), builtin.modelsPath) : builtin.modelsUrl) : '');
            if (!modelsUrl) {
                throw new LIBRAError(`${p}는 자동 모델 목록을 지원하지 않습니다.`, 'MODELS_UNSUPPORTED');
            }
            if (!providerAllowsEmptyKey(p) && !key) {
                throw new LIBRAError('모델 목록을 불러오려면 API 키가 필요합니다.', 'MISSING_KEY');
            }
            const cacheKey = `${p}|${modelsUrl}|${TokenizerEngine.simpleHash(key || 'anon')}`;
            const cached = ProviderModelCache.get(cacheKey);
            if (options?.force !== true && cached && (Date.now() - cached.at) < PROVIDER_MODEL_CACHE_TTL_MS) {
                return cached.models.map(item => ({ ...item }));
            }
            const headers = { Accept: 'application/json' };
            if (key && p === 'gemini') headers['x-goog-api-key'] = key;
            else if (key && p === 'claude') {
                headers['x-api-key'] = key;
                headers['anthropic-version'] = '2023-06-01';
            } else if (key) {
                headers.Authorization = `Bearer ${key}`;
            }
            const fetcher = new BaseProvider();
            const res = await fetcher._fetchWithRetry(modelsUrl, { method: 'GET', headers }, Math.max(5000, Number(preset?.timeout || 20000)));
            if (!res || !res.ok) {
                const detail = await res?.text?.().catch(() => '') || '';
                throw new LIBRAError(`모델 목록 조회 실패 (${res?.status || 'Unknown'}): ${detail.slice(0, 200)}`, 'API_ERROR');
            }
            const payload = typeof res.json === 'function' ? await res.json() : JSON.parse(await res.text());
            const list = Array.isArray(payload) ? payload
                : Array.isArray(payload?.data) ? payload.data
                : Array.isArray(payload?.models) ? payload.models
                : Array.isArray(payload?.items) ? payload.items : [];
            const seen = new Set();
            const models = list.map((item) => {
                const rec = typeof item === 'string' ? { id: item } : (item || {});
                let id = String(rec.id || rec.model || rec.name || rec.slug || '').trim();
                if (p === 'gemini') id = id.replace(/^models\//, '');
                if (!id || seen.has(id)) return null;
                seen.add(id);
                return {
                    id,
                    label: String(rec.displayName || rec.display_name || rec.name || id).trim().replace(/^models\//, '') || id,
                    contextWindow: Number(rec.context_length || rec.context_window || rec.contextWindow || 0) || 0
                };
            }).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
            ProviderModelCache.set(cacheKey, { at: Date.now(), models });
            return models.map(item => ({ ...item }));
        };
        const testLLMConnection = async (config, profile = 'primary') => {
            const startedAt = Date.now();
            const res = await call(config || MemoryEngine.CONFIG, 'Connection probe.', 'Reply with OK.', {
                profile,
                maxTokens: 16,
                forceNonStreaming: profile !== 'aux',
                respectExplicitStreaming: true,
                forceManualOverride: true,
                governorApproved: true,
                reason: 'connection-test',
                label: `test-${profile}`
            });
            return {
                ok: Boolean(res && !res.skipped && String(res.content || '').trim()),
                profile,
                latencyMs: Math.max(0, Date.now() - startedAt),
                content: String(res?.content || '').trim().slice(0, 120)
            };
        };
        const testEmbeddingConnection = async (config) => {
            const startedAt = Date.now();
            const cfg = config || MemoryEngine.CONFIG;
            const provName = canonicalProvider(cfg?.embed?.provider || 'openai');
            const prov = AutoProvider.get(provName);
            const vec = await prov.getEmbedding(cfg, 'connection probe');
            const valid = Array.isArray(vec) && vec.length > 0 && vec.every(n => Number.isFinite(Number(n)));
            return {
                ok: valid,
                provider: provName,
                dims: valid ? vec.length : 0,
                latencyMs: Math.max(0, Date.now() - startedAt)
            };
        };

        return {
            call,
            isConfigured: isLLMProfileConfigured,
            resolveAuxPlan: resolveAuxExecutionPlan,
            areProfilesEquivalent: areLLMProfileRoutesEquivalent,
            describeTopology: describeDualLLMTopology,
            snapshotTopology: buildDualLLMTopologySnapshot,
            listModels: listProviderModels,
            testConnection: testLLMConnection,
            testEmbeddingConnection
        };
    })();

    // ══════════════════════════════════════════════════════════════
    // [CORE] AI Connection facade (shared with extensions through capability `llm:aux`)
    // ══════════════════════════════════════════════════════════════
    const PROVIDER_CATALOG = Object.freeze([
        { id: 'openai', label: 'OpenAI', llm: true, embed: true, placeholder: 'https://api.openai.com/v1' },
        { id: 'risuai_aux', label: 'RisuAI 보조 모델 (키 불필요)', llm: true, embed: false, keyless: true, placeholder: '' },
        { id: 'claude', label: 'Anthropic Claude', llm: true, embed: false, placeholder: 'https://api.anthropic.com/v1' },
        { id: 'gemini', label: 'Google Gemini', llm: true, embed: true, placeholder: 'https://generativelanguage.googleapis.com/v1beta' },
        { id: 'openrouter', label: 'OpenRouter', llm: true, embed: false, placeholder: 'https://openrouter.ai/api/v1' },
        { id: 'deepseek', label: 'DeepSeek', llm: true, embed: false, placeholder: 'https://api.deepseek.com' },
        { id: 'kimi', label: 'Kimi / Moonshot', llm: true, embed: false, placeholder: 'https://api.moonshot.ai/v1' },
        { id: 'z-ai', label: 'Z.ai', llm: true, embed: false, placeholder: 'https://api.z.ai/api/paas/v4' },
        { id: 'together', label: 'Together AI', llm: true, embed: false, placeholder: 'https://api.together.xyz/v1' },
        { id: 'fireworks', label: 'Fireworks AI', llm: true, embed: false, placeholder: 'https://api.fireworks.ai/inference/v1' },
        { id: 'cerebras', label: 'Cerebras', llm: true, embed: false, placeholder: 'https://api.cerebras.ai/v1' },
        { id: 'siliconflow', label: 'SiliconFlow', llm: true, embed: false, placeholder: 'https://api.siliconflow.com/v1' },
        { id: 'nanogpt', label: 'NanoGPT', llm: true, embed: false, placeholder: 'https://nano-gpt.com/api/v1' },
        { id: 'vertex', label: 'Google Vertex AI', llm: true, embed: true, placeholder: '' },
        { id: 'copilot', label: 'GitHub Copilot', llm: true, embed: false, placeholder: '' },
        { id: 'ollama', label: 'Ollama (로컬)', llm: true, embed: true, keyless: true, placeholder: 'http://localhost:11434' },
        { id: 'ollama_cloud', label: 'Ollama Cloud', llm: true, embed: false, placeholder: 'https://ollama.com' },
        { id: 'lmstudio', label: 'LM Studio (로컬)', llm: true, embed: true, keyless: true, placeholder: 'http://localhost:1234/v1' },
        { id: 'voyageai', label: 'Voyage AI', llm: false, embed: true, placeholder: 'https://api.voyageai.com/v1' },
        { id: 'cohere', label: 'Cohere', llm: false, embed: true, placeholder: 'https://api.cohere.com/v2' },
        { id: 'jina', label: 'Jina AI', llm: false, embed: true, placeholder: 'https://api.jina.ai/v1' },
        { id: 'mistral', label: 'Mistral', llm: false, embed: true, placeholder: 'https://api.mistral.ai/v1' },
        { id: 'custom', label: '사용자 지정 (OpenAI 호환)', llm: true, embed: true, placeholder: 'https://.../v1' },
        ...Object.entries(DIRECT_LLM_PROVIDER_REGISTRY)
            .filter(([id]) => !['deepseek', 'kimi', 'z-ai', 'together', 'fireworks', 'cerebras', 'siliconflow'].includes(id))
            .map(([id, def]) => ({ id, label: def.label, llm: true, embed: false, placeholder: def.baseUrl }))
    ]);

    const resolveProfilePreset = (profile = 'primary') => {
        if (profile === 'embed') return { ...CORE_CONFIG.embed };
        if (profile === 'aux') return { ...getLLMProfileConfig(CORE_CONFIG, 'aux').config.llm };
        return { ...CORE_CONFIG.llm };
    };
    const describeProfile = (profile = 'primary') => {
        const preset = resolveProfilePreset(profile);
        const isRisuAux = profile !== 'embed' && canonicalProvider(preset.provider) === 'risuai_aux';
        const hostApiAvailable = Boolean(resolveRisuRunLlmApi());
        const ready = profile === 'embed'
            ? isEmbeddingConfigured(CORE_CONFIG)
            : (isRisuAux ? (CORE_CONFIG.useLLM !== false && hostApiAvailable) : LLMProvider.isConfigured(CORE_CONFIG, profile));
        const base = {
            profile,
            ready,
            provider: String(preset.provider || ''),
            model: isRisuAux ? describeRisuLlmTarget(preset) : String(preset.model || ''),
            enabled: profile === 'aux' ? CORE_CONFIG.auxLlm.enabled === true : true
        };
        if (isRisuAux) {
            base.risuMode = resolveRisuLlmMode(preset);
            base.risuStaticModel = String(preset.risuStaticModel || '').trim();
            base.allowPlugins = Boolean(preset.allowPlugins);
            base.hostApiAvailable = hostApiAvailable;
        }
        return base;
    };

    const AIConnection = Object.freeze({
        catalog: (kind = 'llm') => PROVIDER_CATALOG.filter(p => (kind === 'embed' ? p.embed : p.llm)).map(p => ({ ...p })),
        isConfigured: (profile = 'primary') => LLMProvider.isConfigured(CORE_CONFIG, profile),
        isRisuAuxAvailable: () => Boolean(resolveRisuRunLlmApi()),
        risuModes: () => RISU_LLM_MODES.map(id => ({ id, label: RISU_LLM_MODE_LABELS[id] || id })),
        call: (systemPrompt, userContent, options = {}) => LLMProvider.call(CORE_CONFIG, systemPrompt, userContent, options),
        test: (profile = 'primary') => LLMProvider.testConnection(CORE_CONFIG, profile),
        listModels: (profile = 'primary', options = {}) => LLMProvider.listModels(resolveProfilePreset(profile), options),
        getStatus: () => ({
            primary: describeProfile('primary'),
            aux: describeProfile('aux'),
            embed: describeProfile('embed'),
            topology: LLMProvider.describeTopology(CORE_CONFIG)?.label || 'disabled'
        })
    });


    // ══════════════════════════════════════════════════════════════
    // [AI] Embedding service
    // ══════════════════════════════════════════════════════════════

    const EmbeddingService = (() => {
        const embeddingVectorCache = new LRUCache(5000);
        const debugStats = {
            totalCalls: 0,
            cacheHits: 0,
            providerCalls: 0,
            lastProvider: '',
            lastModel: '',
            lastDims: 0,
            lastStatus: 'idle'
        };
        let embedAuthFailureLock = {
            signature: '',
            disabledUntil: 0,
            reason: ''
        };
        const buildEmbedRuntimeSignature = () => JSON.stringify({
            provider: String(CORE_CONFIG.embed?.provider || '').trim(),
            url: String(CORE_CONFIG.embed?.url || '').trim(),
            model: String(CORE_CONFIG.embed?.model || '').trim(),
            keyHash: String(TokenizerEngine.simpleHash(String(CORE_CONFIG.embed?.key || '')) || '').trim()
        });
        const inFlightEmbeddings = new Map();
        const isValidVector = (vec) => Array.isArray(vec) && vec.length > 0 && vec.every(n => typeof n === 'number' && Number.isFinite(n));
        return {
            getEmbedding: async (text) => {
                debugStats.totalCalls += 1;
                const cache = embeddingVectorCache;
                const cacheKey = `${TokenizerEngine.simpleHash(buildEmbedRuntimeSignature())}::${String(text || '')}`;
                const cachedVec = cache.get(cacheKey);
                if (cachedVec !== undefined) {
                    debugStats.cacheHits += 1;
                    debugStats.lastProvider = CORE_CONFIG.embed?.provider || 'openai';
                    debugStats.lastModel = CORE_CONFIG.embed?.model || '';
                    debugStats.lastDims = Array.isArray(cachedVec) ? cachedVec.length : 0;
                    debugStats.lastStatus = 'cache-hit';
                    if (CORE_CONFIG.debug) {
                        console.log(`[LIBRA][EMBED] cache-hit | provider=${CORE_CONFIG.embed?.provider || 'openai'} | model=${CORE_CONFIG.embed?.model || ''} | chars=${String(text || '').length}`);
                    }
                    return Promise.resolve(cachedVec);
                }
                const sigKey = `${buildEmbedRuntimeSignature()}::${TokenizerEngine.simpleHash(String(text || ''))}`;
                if (inFlightEmbeddings.has(sigKey)) {
                    return inFlightEmbeddings.get(sigKey);
                }
                const task = EmbeddingQueue.enqueue(async () => {
                    const m = CORE_CONFIG.embed || {};
                    const provKey = canonicalProvider(m.provider || 'openai');
                    const resolvedUrl = resolveProviderBaseUrl(provKey, m.url, 'embed');
                    const allowsEmptyKey = providerAllowsEmptyKey(provKey) || provKey === 'custom';
                    if (!resolvedUrl && !provKey) return null;
                    if (!allowsEmptyKey && !String(m.key || '').trim()) return null;
                    const embedSignature = buildEmbedRuntimeSignature();
                    if (
                        embedAuthFailureLock.signature === embedSignature
                        && Date.now() < Number(embedAuthFailureLock.disabledUntil || 0)
                    ) {
                        debugStats.lastProvider = m.provider || 'openai';
                        debugStats.lastModel = m.model || '';
                        debugStats.lastStatus = 'disabled-auth';
                        try {
                            ReliabilityGate.reportFailure('embedding-auth', 'Embedding auth temporarily disabled', {
                                provider: debugStats.lastProvider,
                                model: debugStats.lastModel
                            });
                        } catch {}
                        return null;
                    }

                    try {
                        try {
                            getActivityDashboardAPI()?.recordEmbedding?.({
                                label: '임베딩 벡터 생성',
                                stageLabel: '임베딩 벡터 생성 중'
                            });
                        } catch {}
                        const providerName = m.provider || 'openai';
                        const provider = AutoProvider.get(providerName);
                        debugStats.providerCalls += 1;
                        debugStats.lastProvider = providerName;
                        debugStats.lastModel = m.model || '';
                        debugStats.lastStatus = 'start';
                        const startAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                        if (CORE_CONFIG.debug) {
                            console.log(
                                `[LIBRA][EMBED] start | provider=${providerName} | model=${m.model || ''} | url=${m.url || ''} | chars=${String(text || '').length} | queuePending=${EmbeddingQueue.pendingCount || 0}`
                            );
                        }
                        const rawVec = await provider.getEmbedding(CORE_CONFIG, text);
                        const vec = isValidVector(rawVec) ? rawVec : null;

                        if (vec) cache.set(cacheKey, vec);
                        try {
                            ReliabilityGate.clearFailures('embedding');
                        } catch {}
                        debugStats.lastDims = Array.isArray(vec) ? vec.length : 0;
                        debugStats.lastStatus = vec ? 'success' : 'empty';
                        if (CORE_CONFIG.debug) {
                            const endAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                            console.log(
                                `[LIBRA][EMBED] ${vec ? 'success' : 'empty'} | provider=${providerName} | duration=${Math.max(0, Math.round(endAt - startAt))}ms | dims=${Array.isArray(vec) ? vec.length : 0}`
                            );
                        }
                        return vec;
                    } catch (e) {
                        const message = String(e?.message || e || '');
                        let authDisabled = false;
                        if (/provided api key is invalid|invalid api key|401\b/i.test(message)) {
                            embedAuthFailureLock = {
                                signature: embedSignature,
                                disabledUntil: Date.now() + 300000,
                                reason: 'auth-invalid'
                            };
                            authDisabled = true;
                            try {
                                ReliabilityGate.reportFailure('embedding-auth', message, {
                                    provider: m.provider || 'openai',
                                    model: m.model || ''
                                });
                            } catch {}
                        } else if (embedAuthFailureLock.signature === embedSignature) {
                            embedAuthFailureLock = {
                                signature: '',
                                disabledUntil: 0,
                                reason: ''
                            };
                        }
                        if (!authDisabled) {
                            try {
                                ReliabilityGate.reportFailure('embedding-error', message, {
                                    provider: m.provider || 'openai',
                                    model: m.model || ''
                                });
                            } catch {}
                        }
                        debugStats.lastStatus = authDisabled ? 'disabled-auth' : 'error';
                        try {
                            getActivityDashboardAPI()?.recordEmbedding?.({
                                label: '임베딩 오류',
                                stageLabel: `임베딩 실패: ${e?.message || e}`
                            });
                        } catch {}
                        if (CORE_CONFIG.debug) console.warn('[LIBRA] Embedding Error:', e?.message || e);
                        return null;
                    }
                });
                inFlightEmbeddings.set(sigKey, task);
                try {
                    return await task;
                } finally {
                    inFlightEmbeddings.delete(sigKey);
                }
            },
            getDebugSnapshot: () => ({ ...debugStats, cacheSize: embeddingVectorCache.cache.size }),
            clearCache: () => embeddingVectorCache.clear(),
            cosineSimilarity: (a, b) => {
                if (!a || !b || a.length !== b.length) return 0;
                let dot = 0, normA = 0, normB = 0;
                for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i]; }
                return (normA && normB) ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
            }
        };
    })();

    const isEmbeddingConfigured = (cfg = CORE_CONFIG) => {
        const e = cfg?.embed || {};
        const prov = canonicalProvider(e.provider || 'openai');
        if (!String(e.model || '').trim() && prov !== 'custom') return false;
        return providerAllowsEmptyKey(prov) || prov === 'custom' || Boolean(String(e.key || '').trim());
    };
    // Public embedding connection shared with the memory engine and with extensions (capability: `embedding`).
    const EmbeddingConnection = Object.freeze({
        isConfigured: () => isEmbeddingConfigured(CORE_CONFIG),
        embed: async (text) => {
            const clean = String(text ?? '').slice(0, 8000);
            if (!clean.trim() || !isEmbeddingConfigured(CORE_CONFIG)) return null;
            return EmbeddingService.getEmbedding(clean);
        },
        embedMany: async (texts = []) => {
            const list = (Array.isArray(texts) ? texts : [texts]).slice(0, 64);
            const out = [];
            for (const t of list) out.push(await EmbeddingConnection.embed(t));
            return out;
        },
        similarity: (a, b) => EmbeddingService.cosineSimilarity(a, b),
        test: () => LLMProvider.testEmbeddingConnection(CORE_CONFIG),
        getStatus: () => ({
            configured: isEmbeddingConfigured(CORE_CONFIG),
            provider: CORE_CONFIG.embed.provider,
            model: CORE_CONFIG.embed.model,
            ...EmbeddingService.getDebugSnapshot()
        })
    });


    // ══════════════════════════════════════════════════════════════
    // [MEMORY] LibraDbMemoryEngine — DB-Direct long-term memory (from v3)
    // ══════════════════════════════════════════════════════════════

    const LibraDbMemoryEngine = (() => {
        const PREFIX = 'libra:mem:v1:';
        const CHATS_KEY = `${PREFIX}chats`;
        const ARAYA_PREFIX = 'araya:v1:';
        const ARAYA_CFG_KEY = `${ARAYA_PREFIX}cfg`;
        const ARAYA_CHATS_KEY = `${ARAYA_PREFIX}chats`;
        const arayaCheckedKeys = new Set();
        const CHUNK_SIZE = 25;
        const MAX_DORMANT_RECORDS = 200;
        const AXES = ['E', 'W', 'N', 'P'];
        const CHAR_TTL_MS = 60000;
        const DAY_MIN = 1440;
        const DEFAULT_YEAR = 2000;
        const STALE_PKT_RE = /```(?:[a-z0-9_-]+)?\s*\r?\n?\s*<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)\s*\r?\n?```|<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)/gi;
        const STALE_MEM_RE = /<(?:ARAYA_MEMORY|LIBRA_MEMORY)(?:\s[^>]*)?>[\s\S]*?<\/(?:ARAYA_MEMORY|LIBRA_MEMORY)>/gi;
        const STALE_GUIDE_RE = /\[(?:ARAYA|LIBRA)_PACKET_GUIDE\][\s\S]*?\[\/(?:ARAYA|LIBRA)_PACKET_GUIDE\]/gi;
        const LEGACY_HAYAKU_FENCED_RE = /```(?:[a-z0-9_-]+)?\s*\r?\n?\s*(?:<!--\s*)?HAYAKU_STATE_PACKET_START(?:\s*-->)?[\s\S]*?(?:(?:<!--\s*)?HAYAKU_STATE_PACKET_END(?:\s*-->)?|$)\s*\r?\n?```/gi;
        const LEGACY_HAYAKU_PKT_RE = /(?:<!--\s*)?HAYAKU_STATE_PACKET_START(?:\s*-->)?[\s\S]*?(?:(?:<!--\s*)?HAYAKU_STATE_PACKET_END(?:\s*-->)?|$)/gi;
        const TRANSIENT_P_RE = /(?:답변|대답|응답|반응|결정|수락|거절|선택|기다림|대기|이동|도착|만남|확인|해명|설명|처리|진입|퇴장|귀가|출발|휴식|수면|식사|배웅|방문|연락|통화|답장)\s*(?:대기|기다림|예정|필요|해야\s*함|요구|촉구|받음)?|다음\s*(?:행동|말|턴|반응)|(?:wait(?:ing)?\s+for|await(?:ing)?)\s+(?:reply|response|answer|reaction|decision)/i;
        const DURABLE_P_RE = /약속|계약|맹세|서약|비밀|정체|복수|암살|음모|누명|저주|병|부상|치료|해독|실종|납치|수색|구출|탈출|임무|의뢰|퀘스트|시험|결투|재판|심문|전쟁|반란|마감|기한|\b\d{1,2}\s*월\s*\d{1,2}\s*일|\d+\s*(?:일|주|달|개월|년)\s*(?:후|뒤|이내|남음|까지)|까지|자정|정오|새벽|밤|내일|모레|사흘|vow|oath|contract|quest|deadline|curse|rescue|mission|secret|identity/i;
        const LANG_INSTRUCTIONS = Object.freeze({
            source: 'Write summary and facts in the same language as the dialogue.',
            ko: 'Write all packet values in natural Korean (한국어).',
            en: 'Write all packet values in natural English.',
            ja: 'Write all packet values in natural Japanese (日本語).',
            zh: 'Write all packet values in natural Simplified Chinese (中文).'
        });
        const langInstruction = (lang) => LANG_INSTRUCTIONS[lang] || LANG_INSTRUCTIONS.source;
        const LIBRA_OOC_MODE_MARKERS = ['[LIBRARIAN_OOC_MODE:ACTIVE]', '[LIBRA_OOC_MODE:ACTIVE]'];
        const OOC_RESPONSE_TAG_RE = /^\s*(?:<(?:thinking|thoughts?|think)\b[^>]*>[\s\S]*?<\/(?:thinking|thoughts?|think)>\s*)*<ooc\b[^>]*>[\s\S]*<\/ooc>\s*$/i;
        const OOC_RE = /(?:^|\n)\s*(?:\[?\s*ooc\s*[:\]]|\(ooc\b|\(\([\s\S]+\)\)\s*$|<ooc>[\s\S]*?<\/ooc>\s*$)/i;
        const MEM_QUERY_RE = /^(?:@(?:기억|memory|전체|all|lib|리브라|libra|하야쿠|hayaku|플래시백|flashback|fb|인물|엔티티|entity|세계|월드|world|스토리|story|작가)|\/(?:기억|memory))(?=$|[\s,:：-])/i;
        const ILLUSTRATION_MACRO_RE = /\{\{(?:inlay|img)::[^}]*\}\}/gi;
        const ILLUSTRATION_IMG_RE = /<img\b[^>]*\/?>/gi;
        const SECRET_BLOCK_RE = /\[\[(?:비밀|secret)(?:[^\]]*)\]\][\s\S]*?\[\[\/\s*(?:비밀|secret)\s*\]\]/gi;
        const REVEAL_TAG_RE = /[ \t]*\[\[(?:공개|reveal)(?:\s+[^\]]*)?\]\][ \t]*/gi;
        const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        const B64_LUT = (() => {
            const lut = new Uint8Array(128).fill(255);
            for (let i = 0; i < B64_CHARS.length; i += 1) lut[B64_CHARS.charCodeAt(i)] = i;
            return lut;
        })();

        const chatsCache = new Map();
        const storeLoadPromises = new Map();
        const storeSaveQueues = new Map();
        const charCache = new Map();
        const chatOwner = new Map();
        const cbsCache = new Map();
        const moduleRegexCache = new Map();
        const vectorMemo = new Map();
        const MAX_VECTOR_MEMO = 2048;
        let cachedLocalVecStorage = null;
        let localVecStorageResolved = false;

        const fnv1a64 = (input) => {
            const s = String(input ?? '');
            let h1 = 0x811c9dc5;
            let h2 = 0x9e3779b9;
            for (let i = 0; i < s.length; i += 1) {
                const c = s.charCodeAt(i);
                h1 ^= c;
                h1 = Math.imul(h1, 0x01000193);
                h2 ^= (c + i) & 0xffff;
                h2 = Math.imul(h2, 0x85ebca6b);
            }
            return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
        };

        const storage = () => {
            try { return getLibraApiBridge()?.pluginStorage || null; } catch { return null; }
        };

        const localVecStorage = async () => {
            if (localVecStorageResolved) return cachedLocalVecStorage || storage();
            localVecStorageResolved = true;
            try {
                const api = getLibraApiBridge();
                if (typeof api?.getLocalPluginStorage === 'function') {
                    const localSt = await api.getLocalPluginStorage();
                    if (localSt && typeof localSt.getItem === 'function' && typeof localSt.setItem === 'function') {
                        cachedLocalVecStorage = localSt;
                        return cachedLocalVecStorage;
                    }
                }
            } catch (_) {}
            cachedLocalVecStorage = storage();
            return cachedLocalVecStorage;
        };

        const readJson = async (st, key) => {
            if (!st || typeof st.getItem !== 'function') return null;
            try {
                const raw = await st.getItem(key);
                if (raw == null || raw === '') return null;
                if (typeof raw === 'string') return JSON.parse(raw);
                if (typeof raw === 'object') return raw;
                return null;
            } catch (_) {
                return null;
            }
        };

        const writeJson = async (st, key, val) => {
            if (!st || typeof st.setItem !== 'function') return false;
            try {
                await st.setItem(key, JSON.stringify(val));
                return true;
            } catch (_) {
                return false;
            }
        };

        const manifestKey = (chatKey) => `${PREFIX}c:${chatKey}:manifest`;
        const chunkKey = (chatKey, cid) => `${PREFIX}c:${chatKey}:chunk:${cid}`;
        const vecKey = (chatKey, cid) => `${PREFIX}c:${chatKey}:vec:${cid}`;
        const episodesKey = (chatKey) => `${PREFIX}c:${chatKey}:episodes`;
        const epVecKey = (chatKey) => `${PREFIX}c:${chatKey}:epvec`;
        const stateKey = (chatKey) => `${PREFIX}c:${chatKey}:state`;
        const correctionsKey = (chatKey) => `${PREFIX}c:${chatKey}:corrections`;
        const arayaChatCfgKey = (chatKey) => `${ARAYA_PREFIX}c:${chatKey}:cfg`;
        const arayaManifestKey = (chatKey) => `${ARAYA_PREFIX}c:${chatKey}:manifest`;
        const arayaChunkKey = (chatKey, cid) => `${ARAYA_PREFIX}c:${chatKey}:chunk:${cid}`;
        const arayaVecKey = (chatKey, cid) => `${ARAYA_PREFIX}c:${chatKey}:vec:${cid}`;
        const arayaEpisodesKey = (chatKey) => `${ARAYA_PREFIX}c:${chatKey}:episodes`;
        const arayaEpVecKey = (chatKey) => `${ARAYA_PREFIX}c:${chatKey}:epvec`;

        const msgIdOf = (m, i) => (m?.chatId ? String(m.chatId) : `__idx_${i}`);
        const extractMessageRole = (msg) => {
            const r = String(msg?.role || '').trim().toLowerCase();
            if (r === 'user') return 'user';
            if (r === 'char' || r === 'assistant' || r === 'model') return 'assistant';
            return r || 'assistant';
        };
        const extractMessageText = (msg) => {
            if (!msg) return '';
            if (typeof msg === 'string') return msg;
            if (typeof msg.data === 'string') return msg.data;
            if (typeof msg.content === 'string') return msg.content;
            if (Array.isArray(msg.content)) {
                return msg.content.map((p) => (typeof p === 'string' ? p : String(p?.text || p?.content || ''))).filter(Boolean).join('\n');
            }
            return String(msg.text || '');
        };

        const cleanSourceText = (raw, rulesOrTags = null) => {
            const rulesInput = (rulesOrTags === null || rulesOrTags === undefined)
                ? { sourceRules: CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: CORE_CONFIG.memory.sourceIgnoreTags }
                : rulesOrTags;
            const rules = resolveEffectiveSourceRules(rulesInput);
            const base = String(raw || '')
                .replace(/<(thoughts?|think|reasoning|analysis)(?:\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi, '')
                .replace(STALE_PKT_RE, '')
                .replace(STALE_MEM_RE, '');
            const projected = projectSourceRules(base, rules).text;
            const tagCleaned = projected
                .replace(SECRET_BLOCK_RE, '')
                .replace(REVEAL_TAG_RE, '')
                .replace(ILLUSTRATION_IMG_RE, '')
                .replace(ILLUSTRATION_MACRO_RE, '');
            return tagCleaned
                .replace(/\r\n?/g, '\n')
                .replace(/[ \t]+\n/g, '\n')
                .replace(/\n{3,}/g, '\n\n')
                .trim();
        };

        const stripArayaContextArtifacts = (text, opts = {}) => {
            const { isSystem = false, stripAraya = true, stripLegacyHayaku = false } = opts;
            let removedCount = 0;
            let out = String(text ?? '');
            const res = [
                ...(stripAraya ? [...(!isSystem ? [STALE_PKT_RE] : []), STALE_MEM_RE, STALE_GUIDE_RE] : []),
                ...(stripLegacyHayaku && !isSystem ? [LEGACY_HAYAKU_FENCED_RE, LEGACY_HAYAKU_PKT_RE] : [])
            ];
            for (const re of res) {
                out = out.replace(re, () => {
                    removedCount += 1;
                    return '';
                });
            }
            return { text: out.replace(/\n{3,}/g, '\n\n').trim(), removedCount };
        };

        const cleanMessageContent = (content, opts = {}) => {
            const stripAraya = opts.stripArtifacts !== false;
            const stripLegacy = opts.stripLegacyHayaku === true;
            const isSystem = opts.isSystem === true;
            let removed = 0;
            const cleanStr = (s) => {
                if (!stripAraya && !stripLegacy) return s;
                const r = stripArayaContextArtifacts(s, { isSystem, stripAraya, stripLegacyHayaku: stripLegacy });
                removed += r.removedCount;
                return r.text;
            };
            if (typeof content === 'string') return { content: cleanStr(content), removed };
            if (Array.isArray(content)) {
                let changed = false;
                const nextParts = [];
                for (const part of content) {
                    if (typeof part === 'string') {
                        const c = cleanStr(part);
                        if (c !== part) changed = true;
                        if (c) nextParts.push(c);
                    } else if (part && typeof part === 'object') {
                        let nextPart = part;
                        for (const key of ['text', 'content']) {
                            if (typeof part[key] === 'string') {
                                const c = cleanStr(part[key]);
                                if (c !== part[key]) {
                                    if (nextPart === part) nextPart = { ...part };
                                    nextPart[key] = c;
                                    changed = true;
                                }
                            }
                        }
                        if ((nextPart.type === 'text' || typeof nextPart.text === 'string') && !nextPart.text && !nextPart.content && Object.keys(nextPart).length <= 2) {
                            changed = true;
                            continue;
                        }
                        nextParts.push(nextPart);
                    } else {
                        nextParts.push(part);
                    }
                }
                return { content: changed ? nextParts : content, removed };
            }
            return { content, removed: 0 };
        };

        const sanitizeOutgoingMessages = (messages = [], opts = { stripArtifacts: true, stripLegacyHayaku: false }) => {
            if (!Array.isArray(messages) || !messages.length) return { messages: Array.isArray(messages) ? messages : [], strippedCount: 0 };
            let strippedCount = 0;
            const out = [];
            for (const m of messages) {
                if (!m) { out.push(m); continue; }
                const role = String(m.role || '').trim().toLowerCase();
                const res = cleanMessageContent(m.content, { ...opts, isSystem: role === 'system' || role === 'developer' });
                strippedCount += res.removed;
                const isEmptyStr = typeof res.content === 'string' && !res.content.trim();
                const isEmptyArr = Array.isArray(res.content) && !res.content.length;
                if ((role === 'system' || role === 'developer') && res.removed > 0 && (isEmptyStr || isEmptyArr)) continue;
                out.push(res.content === m.content ? m : { ...m, content: res.content });
            }
            return { messages: out, strippedCount };
        };

        const evalLightCbs = (input, ctx = {}, depth = 0) => {
            const str = String(input ?? '');
            if (!str || depth > 16 || !str.includes('{{')) return str;
            const chatVars = ctx.chatVars || (ctx.chatVars = {});
            const globalVars = ctx.globalVars || {};
            const evalSimple = (expr) => {
                const inner = String(expr || '').trim();
                const parts = inner.split('::');
                const cmd = String(parts[0] || '').trim().toLowerCase();
                if (cmd === 'user') return String(ctx.personaName || 'User');
                if (cmd === 'char') return String(ctx.charName || 'Character');
                if (cmd === 'chat_index') return String(ctx.chatIndex ?? 0);
                if (cmd === 'getvar' || cmd === 'var') return String(chatVars[parts[1]] ?? 'null');
                if (cmd === 'getglobalvar') return String(globalVars[parts[1]] ?? 'null');
                if (cmd === 'setvar') { chatVars[parts[1]] = String(parts[2] ?? ''); return ''; }
                if (cmd === 'equal') return String(evalLightCbs(parts[1] || '', ctx, depth + 1) === evalLightCbs(parts[2] || '', ctx, depth + 1));
                if (cmd === 'greater_equal') return String(Number(evalLightCbs(parts[1] || '0', ctx, depth + 1)) >= Number(evalLightCbs(parts[2] || '0', ctx, depth + 1)));
                if (cmd === 'or') return String(parts.slice(1).some(p => { const v = evalLightCbs(p, ctx, depth + 1); return v === 'true' || v === '1'; }));
                return `{{${inner}}}`;
            };
            let out = '';
            for (let i = 0; i < str.length;) {
                const m = str.slice(i).match(/^\{\{#(if|when)(?:::|\s+)/i);
                if (m) {
                    let bd = 1;
                    let p = i + 2;
                    while (p < str.length && bd > 0) {
                        if (str[p] === '{' && str[p + 1] === '{') { bd += 1; p += 2; }
                        else if (str[p] === '}' && str[p + 1] === '}') { bd -= 1; if (bd === 0) break; p += 2; }
                        else p += 1;
                    }
                    const closeTag = `{{/${m[1].toLowerCase()}}}`;
                    const endIdx = bd === 0 ? str.toLowerCase().indexOf(closeTag, p + 2) : -1;
                    if (bd === 0 && endIdx >= 0) {
                        const cond = str.slice(i + m[0].length, p);
                        const body = str.slice(p + 2, endIdx);
                        const val = evalLightCbs(cond, ctx, depth + 1).trim().toLowerCase();
                        if (val && val !== 'false' && val !== '0' && val !== 'null') out += evalLightCbs(body, ctx, depth + 1).replace(/^\r?\n|\r?\n$/g, '');
                        i = endIdx + closeTag.length;
                        continue;
                    }
                }
                out += str[i];
                i += 1;
            }
            for (let pass = 0; pass < 4 && out.includes('{{'); pass += 1) {
                const next = out.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => evalSimple(inner));
                if (next === out) break;
                out = next;
            }
            return out;
        };

        const parseCBS = async (chatKey, text, opts = {}, fallbackCtx = {}) => {
            const src = String(text ?? '');
            if (!src || !src.includes('{{')) return src;
            const runVar = opts?.runVar === true;
            const ck = runVar ? '' : `${chatKey}\u0000${opts?.messageIndex ?? -1}\u0000${opts?.role || ''}\u0000${fnv1a64(src)}`;
            if (ck && cbsCache.has(ck)) return cbsCache.get(ck);
            const api = getLibraApiBridge();
            let res = '';
            if (typeof api?.parseRisuChat === 'function') {
                try {
                    const out = await api.parseRisuChat(src, opts);
                    res = typeof out === 'string' ? out : String(out ?? '');
                } catch (_) {
                    res = evalLightCbs(src, fallbackCtx);
                }
            } else {
                res = evalLightCbs(src, fallbackCtx);
            }
            if (ck) {
                cbsCache.set(ck, res);
                if (cbsCache.size > 1024) {
                    const first = cbsCache.keys().next().value;
                    if (first !== undefined) cbsCache.delete(first);
                }
            }
            return res;
        };

        const normalizeRegexEntry = (e) => {
            if (!e || typeof e !== 'object') return null;
            return {
                comment: String(e.comment ?? ''),
                in: String(e.in ?? ''),
                out: String(e.out ?? ''),
                type: String(e.type ?? ''),
                ableFlag: Boolean(e.ableFlag),
                flag: typeof e.flag === 'string' ? e.flag : ''
            };
        };
        const editProcessOnly = (list) => (Array.isArray(list) ? list.map(normalizeRegexEntry).filter(e => e && e.type === 'editprocess' && e.in) : []);
        const regexKey = (source, e) => `${source}:${fnv1a64(`${e.in}\u0000${e.out}\u0000${e.ableFlag ? e.flag || '' : 'g'}`).slice(0, 8)}`;
        const runRegexScripts = (mode, text, scripts, cbsFn) => {
            let cur = String(text ?? '').replace(/\r\n/g, '\n');
            if (!Array.isArray(scripts) || !scripts.length) return cur;
            const bucketOf = f => (f.includes('<move_top>') ? 0 : (f.includes('<move_bottom>') ? 2 : 1));
            const orderOf = f => Number(/<order\s+(-?\d+)>/i.exec(f)?.[1] || 0);
            const matching = [];
            for (let i = 0; i < scripts.length; i += 1) {
                const s = scripts[i];
                if (!s || s.type !== mode || !s.in || String(s.out ?? '').startsWith('@@')) continue;
                const flagText = s.ableFlag ? String(s.flag || 'g') : 'g';
                matching.push({ s, flagText, bucket: bucketOf(flagText), order: orderOf(flagText), idx: i });
            }
            matching.sort((a, b) => (a.bucket - b.bucket) || (b.order - a.order) || (a.idx - b.idx));
            for (const { s, flagText } of matching) {
                try {
                    const inPat = (s.ableFlag && flagText.includes('<cbs>') && typeof cbsFn === 'function') ? String(cbsFn(s.in)) : s.in;
                    if (!inPat) continue;
                    let meta = '';
                    for (const [k, ch] of [['<ignore_case>', 'i'], ['<multiline>', 'm'], ['<dotall>', 's'], ['<global>', 'g']]) {
                        if (flagText.includes(k)) meta += ch;
                    }
                    let flags = Array.from(new Set((flagText.replace(/<[^>]+>/g, '').replace(/[^dgimsuvy]/g, '') + meta).split(''))).join('');
                    if (!flags.includes('g') && !flagText.includes('<no_g>')) flags += 'g';
                    const re = new RegExp(inPat, flags);
                    if (!re.test(cur)) continue;
                    re.lastIndex = 0;
                    let rawOut = String(s.out ?? '').replace(/\\n/g, '\n');
                    if (flagText.includes('<no_end_nl>') && rawOut.endsWith('\n')) rawOut = rawOut.slice(0, -1);
                    cur = cur.replace(re, (...args) => {
                        const whole = args[0];
                        const hasG = args.length >= 4 && typeof args[args.length - 1] === 'object' && args[args.length - 1] !== null && typeof args[args.length - 2] === 'string';
                        const groups = hasG ? args[args.length - 1] : null;
                        const inputStr = hasG ? args[args.length - 2] : args[args.length - 1];
                        const offset = hasG ? args[args.length - 3] : args[args.length - 2];
                        const caps = hasG ? args.slice(1, -3) : args.slice(1, -2);
                        const sub = rawOut.replace(/\$(?:\$|&|`|'|<([^>]+)>|(\d{1,2}))/g, (tok, gn, ns) => {
                            if (tok === '$$') return '$';
                            if (tok === '$&') return whole;
                            if (tok === '$`') return typeof inputStr === 'string' ? inputStr.slice(0, offset) : '';
                            if (tok === "$'") return typeof inputStr === 'string' ? inputStr.slice(offset + whole.length) : '';
                            if (gn !== undefined) return groups?.[gn] !== undefined ? String(groups[gn]) : '';
                            const n = parseInt(ns, 10);
                            return n === 0 ? whole : ((n >= 1 && n <= caps.length && caps[n - 1] !== undefined) ? String(caps[n - 1]) : '');
                        });
                        return (sub.includes('{{') && typeof cbsFn === 'function') ? String(cbsFn(sub)) : sub;
                    });
                } catch (_) {}
            }
            return cur;
        };

        const loadModuleRegex = async (chatKey, charObj, chatObj, force = false) => {
            if (!force && moduleRegexCache.has(chatKey)) return moduleRegexCache.get(chatKey);
            const out = [];
            const api = getLibraApiBridge();
            try {
                if (typeof api?.getDatabase === 'function') {
                    const db = await api.getDatabase(['modules', 'enabledModules']);
                    if (Array.isArray(db?.modules)) {
                        const enabled = new Set([
                            ...(Array.isArray(db.enabledModules) ? db.enabledModules : []),
                            ...(Array.isArray(chatObj?.modules) ? chatObj.modules : []),
                            ...(Array.isArray(charObj?.modules) ? charObj.modules : [])
                        ]);
                        for (const mod of db.modules) {
                            if (mod && enabled.has(mod.id)) out.push(...editProcessOnly(mod.regex || mod.customScripts));
                        }
                    }
                }
            } catch (_) {}
            moduleRegexCache.set(chatKey, out);
            return out;
        };

        const collectRegexEntries = async (scope, store, cfg, forceModRefresh = false) => {
            const mem = cfg?.memory && typeof cfg.memory === 'object' ? cfg.memory : CORE_CONFIG.memory;
            const chatUpload = Array.isArray(store?.manifest?.chatRegex) && store.manifest.chatRegex.length > 0;
            const useChar = mem.useCharRegex !== false;
            const useMod = mem.useModuleRegex !== false;
            const charList = chatUpload
                ? editProcessOnly(store.manifest.chatRegex)
                : (useChar ? editProcessOnly(scope?.char?.customscript || scope?.char?.customScripts) : []);
            const modList = useMod
                ? await loadModuleRegex(store.chatKey, scope?.char, scope?.chat, forceModRefresh)
                : [];
            const off = new Set(store?.manifest?.regexOff || []);
            const charSrc = chatUpload ? 'upload' : 'char';
            const activeEntries = [
                ...charList.filter(e => !off.has(regexKey(charSrc, e))),
                ...modList.filter(e => !off.has(regexKey('module', e)))
            ];
            return { charList, modList, chatUpload, charSrc, activeEntries };
        };

        const prepareMessagesWithCbsRegex = async (scope, store, cfg, rawItems, sourceRulesInput = null) => {
            const { activeEntries } = await collectRegexEntries(scope, store, cfg);
            const fallbackCtx = { charName: scope?.char?.name || store?.manifest?.charName || 'Character', personaName: store?.manifest?.personaName || 'User' };
            const cbsSync = s => evalLightCbs(s, fallbackCtx);
            const preppedScripts = [];
            for (const s of activeEntries) {
                const inPat = (s.ableFlag && s.flag.includes('<cbs>') && s.in.includes('{{')) ? await parseCBS(store.chatKey, s.in, {}, fallbackCtx) : s.in;
                const groupDep = /\$(\d|&|<|`|\')/.test(s.out) && s.out.includes('{{');
                const outPat = (!groupDep && s.out.includes('{{')) ? await parseCBS(store.chatKey, s.out, {}, fallbackCtx) : s.out;
                preppedScripts.push({ ...s, in: inPat, out: outPat, flag: s.flag.replace(/<cbs>/gi, '') });
            }
            const effectiveRules = resolveEffectiveSourceRules(sourceRulesInput ?? cfg?.memory ?? CORE_CONFIG.memory);
            const out = [];
            for (const item of rawItems) {
                let t = String(item.text ?? '').replace(STALE_PKT_RE, '').trim();
                if (t.includes('{{')) t = await parseCBS(store.chatKey, t, { messageIndex: item.index, role: item.role }, fallbackCtx);
                const rxApplied = preppedScripts.length ? runRegexScripts('editprocess', t, preppedScripts, cbsSync) : t;
                const clean = cleanSourceText(rxApplied, effectiveRules);
                out.push({ ...item, clean });
            }
            return out;
        };

        const isOocResponseContent = (value = '') => OOC_RESPONSE_TAG_RE.test(String(value ?? ''));
        const stripOocInputWrapper = (text) => {
            let s = String(text || '').trim();
            const unwrappedTag = /^<ooc\b[^>]*>([\s\S]*)<\/ooc>$/i.exec(s);
            if (unwrappedTag) s = unwrappedTag[1].trim();
            const unwrappedParen = /^\(\(([\s\S]*)\)\)$/.exec(s);
            if (unwrappedParen) s = unwrappedParen[1].trim();
            s = s.replace(/^(?:\[\s*ooc\s*[:\]]\s*|\(\s*ooc\s*[:)]\s*|ooc\s*[:：]\s*)/i, '').trim();
            return s;
        };
        const isOocMessage = (text) => {
            const s = String(text || '').trim();
            if (!s) return false;
            if (MEM_QUERY_RE.test(stripOocInputWrapper(s))) return true;
            if (OOC_RE.test(s) && s.length < 500) return true;
            if (/^<ooc\b[^>]*>[\s\S]*<\/ooc>$/i.test(s)) return true;
            return false;
        };
        const parseOocRequest = (messages = [], options = {}) => {
            const list = Array.isArray(messages) ? messages : [];
            let markerActive = false;
            let lastUserRaw = '';
            for (const msg of list) {
                if (!msg || typeof msg !== 'object') continue;
                const body = extractMessageText(msg);
                if (!body) continue;
                const role = String(msg.role || (msg.isUser ? 'user' : '') || '').trim().toLowerCase();
                if ((role === 'system' || role === 'developer') && LIBRA_OOC_MODE_MARKERS.some(m => body.toUpperCase().includes(m))) {
                    markerActive = true;
                }
                if (role === 'user' || role === 'human') lastUserRaw = body;
            }
            const rawUserText = String(options?.userText ?? lastUserRaw ?? '').trim();
            const unwrapped = stripOocInputWrapper(rawUserText);
            let rest = unwrapped;
            let queryTriggered = false;
            const targets = { memory: false, all: false, extensions: [] };
            const addExt = (id) => { if (!targets.extensions.includes(id)) targets.extensions.push(id); };
            while (rest) {
                const m = /^(@(?:기억|memory|전체|all|lib|리브라|libra|하야쿠|hayaku|플래시백|flashback|fb|인물|엔티티|entity|세계|월드|world|스토리|story|작가)|\/(?:기억|memory))(?=$|[\s,:：-])[\s,:：-]*/i.exec(rest);
                if (!m) break;
                queryTriggered = true;
                const tok = m[1].toLowerCase().replace(/^[@/]/, '');
                if (['기억', 'memory', '전체', 'all', 'lib'].includes(tok)) {
                    targets.memory = true;
                    targets.all = true;
                } else if (tok === '리브라' || tok === 'libra' || tok === '하야쿠' || tok === 'hayaku' || tok === '플래시백' || tok === 'flashback' || tok === 'fb') {
                    targets.memory = true;
                } else if (['인물', '엔티티', 'entity'].includes(tok)) {
                    addExt('libra.entity.core');
                } else if (['세계', '월드', 'world'].includes(tok)) {
                    addExt('libra.world.core');
                } else if (['스토리', 'story', '작가'].includes(tok)) {
                    addExt('libra.story.author');
                }
                rest = rest.slice(m[0].length).trim();
            }
            const manualMode = options?.oocMode === true;
            const textIsOoc = isOocMessage(rawUserText);
            const active = Boolean(markerActive || manualMode || textIsOoc || queryTriggered);
            return {
                active,
                queryTriggered,
                queryText: rest,
                rawUserText,
                source: markerActive ? 'marker' : (manualMode ? 'manual' : (queryTriggered ? 'prefix' : (textIsOoc ? 'inline' : ''))),
                targets
            };
        };

        const isSyntheticUserMeta = (msg) => {
            if (!msg || typeof msg !== 'object') return false;
            const memo = String(msg.memo || '').trim().toLowerCase();
            return memo.startsWith('libra:') || memo.startsWith('araya:') || memo.startsWith('system:');
        };

        const hasChatProvenance = (msg) => Boolean(msg && (msg.chatId || msg.memo));

        const trimChatForInFlightReroll = (chat, outgoingMessages = []) => {
            if (!chat || !Array.isArray(chat.message) || chat.message.length < 2) return chat;
            const chatMsgs = chat.message;
            const tailRole = extractMessageRole(chatMsgs[chatMsgs.length - 1]);
            if (tailRole === 'user') return chat;
            const list = Array.isArray(outgoingMessages) ? outgoingMessages : [];
            let targetMemo = '';
            for (let i = list.length - 1; i >= 0; i -= 1) {
                const m = list[i];
                if (!m || typeof m !== 'object') continue;
                const r = String(m.role || '').trim().toLowerCase();
                if (r === 'system' || r === 'developer') continue;
                if (r === 'assistant' && !hasChatProvenance(m)) continue;
                if (r === 'user' && !isSyntheticUserMeta(m) && m.memo) {
                    targetMemo = String(m.memo).trim();
                    break;
                }
                if (r === 'user' && !isSyntheticUserMeta(m)) break;
            }
            if (!targetMemo) return chat;
            for (let k = chatMsgs.length - 1; k >= 0; k -= 1) {
                if (String(chatMsgs[k]?.chatId || '').trim() === targetMemo) {
                    if (k === chatMsgs.length - 1) return chat;
                    return { ...chat, message: chatMsgs.slice(0, k + 1) };
                }
            }
            return chat;
        };

        const extractLiveTurns = (chat, ignoreOrRules = null, cleanFn = null) => {
            const effectiveRules = resolveEffectiveSourceRules(ignoreOrRules ?? { sourceRules: CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: CORE_CONFIG.memory.sourceIgnoreTags });
            const msgs = Array.isArray(chat?.message) ? chat.message : [];
            const turns = [];
            let pendingU = [];
            let pendingA = [];
            let pendingIds = [];
            let prevChain = 'genesis';

            const cleanOne = (raw, idx) => (typeof cleanFn === 'function' ? cleanFn(raw, idx) : cleanSourceText(raw, effectiveRules));

            const flush = () => {
                if (!pendingA.length) return;
                const rawU = pendingU.map(x => x.raw).join('\n').trim();
                const rawA = pendingA.map(x => x.raw).join('\n').trim();
                const cleanU = pendingU.map(x => x.clean).filter(Boolean).join('\n').trim();
                const cleanA = pendingA.map(x => x.clean).filter(Boolean).join('\n').trim();
                if ((!cleanU && !cleanA) || isOocMessage(rawU) || isOocResponseContent(rawA) || (isOocMessage(cleanU) && !cleanA)) {
                    pendingU = [];
                    pendingA = [];
                    pendingIds = [];
                    return;
                }
                const inlinePacket = parseFlatPacket(rawA, { source: 'inline', allowBare: false });
                const rawHash = fnv1a64(`${rawU}\u0000${rawA}`);
                const contentHash = fnv1a64(`${cleanU}\u0000${cleanA}`);
                const chainHash = fnv1a64(`${prevChain}\u0001${contentHash}`);
                prevChain = chainHash;
                turns.push({
                    turnIdx: turns.length + 1,
                    msgChatIds: pendingIds.slice(),
                    rawU,
                    rawA,
                    rawHash,
                    cleanU,
                    cleanA,
                    inlinePacket,
                    contentHash,
                    chainHash
                });
                pendingU = [];
                pendingA = [];
                pendingIds = [];
            };

            for (let i = 0; i < msgs.length; i += 1) {
                const m = msgs[i];
                if (!m || typeof m !== 'object') continue;
                const role = extractMessageRole(m);
                const raw = extractMessageText(m);
                const mid = msgIdOf(m, i);
                if (role === 'user') {
                    if (pendingA.length > 0) flush();
                    pendingU.push({ raw, clean: cleanOne(raw, i) });
                    pendingIds.push(mid);
                } else {
                    if (!pendingU.length && i === 0) continue; // skip opening greeting
                    pendingA.push({ raw, clean: cleanOne(raw, i) });
                    pendingIds.push(mid);
                }
            }
            flush();
            return turns;
        };

        const makeChatKey = (charObj, chatObj, ci = 0, chi = 0, explicitScopeId = '') => {
            const rawExplicit = String(explicitScopeId || '').trim();
            if (rawExplicit && rawExplicit !== 'global' && !charObj && !chatObj) {
                return fnv1a64(rawExplicit).slice(0, 12);
            }
            const rawKey = (charObj?.chaId && chatObj?.id)
                ? `${charObj.chaId}_${chatObj.id}`
                : (chatObj?.id || rawExplicit || `${charObj?.chaId || charObj?.name || 'char'}_${ci}_${chi}`);
            return fnv1a64(rawKey).slice(0, 12);
        };

        const resolveCurrentChatScope = async (fresh = false) => {
            const api = getLibraApiBridge();
            if (!api) return { chatKey: makeChatKey(null, null, 0, 0, 'global'), rawScopeId: 'global', label: 'Default Chat', chat: null, char: null, charIdx: 0, chatIdx: 0 };
            let ci = 0;
            let chi = 0;
            try {
                const [a, b] = await Promise.all([
                    typeof api.getCurrentCharacterIndex === 'function' ? api.getCurrentCharacterIndex().catch(() => 0) : 0,
                    typeof api.getCurrentChatIndex === 'function' ? api.getCurrentChatIndex().catch(() => 0) : 0
                ]);
                ci = Number(a) || 0;
                chi = Number(b) || 0;
            } catch (_) {}
            let charObj = null;
            if (typeof api.getCharacterFromIndex === 'function') {
                charObj = await api.getCharacterFromIndex(ci).catch(() => null);
            }
            if (!charObj && typeof api.getCharacter === 'function') {
                charObj = await api.getCharacter().catch(() => null);
            }
            if (charObj && Number.isInteger(charObj.chatPage) && (!api.getCurrentChatIndex)) {
                chi = charObj.chatPage;
            }
            let chatObj = null;
            if (typeof api.getChatFromIndex === 'function') {
                chatObj = await api.getChatFromIndex(ci, chi).catch(() => null);
            }
            if (!chatObj && charObj && Array.isArray(charObj.chats)) {
                chatObj = charObj.chats[chi] || charObj.chats[charObj.chatPage] || charObj.chats[0] || null;
            }
            const rawScopeId = String(chatObj?.id || getChatRuntimeScopeKey(chatObj, charObj) || 'global').trim() || 'global';
            const chatKey = makeChatKey(charObj, chatObj, ci, chi, rawScopeId);
            if (charObj?.chaId && chatObj?.id) chatOwner.set(chatObj.id, charObj.chaId);
            if (!fresh && charObj?.chaId) {
                charCache.set(charObj.chaId, { char: charObj, at: Date.now() });
            }
            return {
                chatKey,
                rawScopeId,
                label: `${charObj?.name || 'Character'} #${chi + 1}`,
                chat: chatObj,
                char: charObj,
                charIdx: ci,
                chatIdx: chi
            };
        };

        // ── Int8 Vector Quantization ──
        const b64EncodeBytes = (bytes) => {
            let out = '';
            for (let i = 0; i < bytes.length; i += 3) {
                const b0 = bytes[i];
                const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
                const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
                out += B64_CHARS[b0 >> 2] + B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)]
                    + (i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=')
                    + (i + 2 < bytes.length ? B64_CHARS[b2 & 63] : '=');
            }
            return out;
        };

        const b64DecodeBytes = (str) => {
            const s = String(str || '').replace(/=+$/, '');
            const out = new Uint8Array((s.length * 3) >> 2);
            let p = 0;
            for (let i = 0; i < s.length; i += 4) {
                const c0 = B64_LUT[s.charCodeAt(i)] ?? 0;
                const c1 = B64_LUT[s.charCodeAt(i + 1)] ?? 0;
                const c2 = i + 2 < s.length ? (B64_LUT[s.charCodeAt(i + 2)] ?? 0) : 0;
                const c3 = i + 3 < s.length ? (B64_LUT[s.charCodeAt(i + 3)] ?? 0) : 0;
                out[p++] = (c0 << 2) | (c1 >> 4);
                if (i + 2 < s.length) out[p++] = ((c1 & 15) << 4) | (c2 >> 2);
                if (i + 3 < s.length) out[p++] = ((c2 & 3) << 6) | c3;
            }
            return out.subarray(0, p);
        };

        const quantizeVector = (floatArr) => {
            const arr = Array.isArray(floatArr) || ArrayBuffer.isView(floatArr) ? floatArr : [];
            const n = arr.length;
            if (!n) return { dim: 0, scale: 1, q8: '' };
            let maxAbs = 0;
            for (let i = 0; i < n; i += 1) {
                const v = Math.abs(Number(arr[i]) || 0);
                if (v > maxAbs) maxAbs = v;
            }
            const scale = maxAbs > 0 ? (maxAbs / 127) : 1;
            const u8 = new Uint8Array(n);
            for (let i = 0; i < n; i += 1) {
                const q = Math.round((Number(arr[i]) || 0) / scale) + 128;
                u8[i] = q < 1 ? 1 : (q > 255 ? 255 : q);
            }
            return { dim: n, scale, q8: b64EncodeBytes(u8) };
        };

        const dequantizeVector = (entry) => {
            if (!entry || !entry.q8) return null;
            const u8 = b64DecodeBytes(entry.q8);
            const dim = Math.min(Number(entry.dim) || u8.length, u8.length);
            const scale = Number(entry.scale) || 1;
            const out = new Float32Array(dim);
            for (let i = 0; i < dim; i += 1) {
                out[i] = (u8[i] - 128) * scale;
            }
            return out;
        };

        const cosineSimilarity = (a, b) => {
            if (!a || !b || !a.length || a.length !== b.length) return 0;
            let dot = 0;
            let na = 0;
            let nb = 0;
            for (let i = 0; i < a.length; i += 1) {
                const va = a[i];
                const vb = b[i];
                dot += va * vb;
                na += va * va;
                nb += vb * vb;
            }
            const denom = Math.sqrt(na) * Math.sqrt(nb);
            return denom > 0 ? (dot / denom) : 0;
        };

        const decodeCachedVector = (chatKey, recId, vEntry) => {
            if (!vEntry?.q8) return null;
            const mk = `${chatKey}\0${recId}\0${vEntry.q8.slice(0, 16)}`;
            if (vectorMemo.has(mk)) {
                const hit = vectorMemo.get(mk);
                vectorMemo.delete(mk);
                vectorMemo.set(mk, hit);
                return hit;
            }
            const vec = dequantizeVector(vEntry);
            if (vec) {
                vectorMemo.set(mk, vec);
                if (vectorMemo.size > MAX_VECTOR_MEMO) {
                    const first = vectorMemo.keys().next().value;
                    if (first !== undefined) vectorMemo.delete(first);
                }
            }
            return vec;
        };

        const embeddingProfileKey = (cfg = MemoryEngine.CONFIG) => {
            const emb = cfg?.embed || {};
            if (!String(emb.key || '').trim() && String(emb.provider || '').toLowerCase() !== 'ollama') return '';
            return fnv1a64(`${String(emb.provider || 'openai').toLowerCase()}|${String(emb.url || '')}|${String(emb.model || '')}`).slice(0, 12);
        };

        const arayaEmbeddingProfileKeysForCfg = (cfg = MemoryEngine.CONFIG, dimsHint = 0) => {
            const emb = cfg?.embed || {};
            const provider = String(emb.provider || 'openai').trim().toLowerCase() || 'openai';
            const model = String(emb.model || '').trim() || (provider === 'voyage' ? 'voyage-3.5' : (provider === 'voyage-context' ? 'voyage-context-4' : 'text-embedding-3-small'));
            const rawUrl = String(emb.url || '').trim().replace(/\/+$/, '');
            const urlCandidates = new Set();
            if (rawUrl) urlCandidates.add(rawUrl);
            if (provider === 'openai') {
                if (!rawUrl || /\/v\d+$/i.test(rawUrl)) {
                    urlCandidates.add(rawUrl ? `${rawUrl}/embeddings` : 'https://api.openai.com/v1/embeddings');
                } else if (!/\/embeddings$/i.test(rawUrl)) {
                    urlCandidates.add(`${rawUrl}/embeddings`);
                }
            } else if (provider === 'voyage') {
                urlCandidates.add('https://api.voyageai.com/v1/embeddings');
                if (rawUrl && !/\/embeddings$/i.test(rawUrl)) urlCandidates.add(`${rawUrl}/embeddings`);
            } else if (provider === 'voyage-context') {
                urlCandidates.add('https://api.voyageai.com/v1/contextualizedembeddings');
            }
            const dimsList = [0];
            if (Number(dimsHint) > 0) dimsList.push(Number(dimsHint));
            const out = new Set();
            for (const u of urlCandidates) {
                for (const d of dimsList) {
                    out.add(fnv1a64(`${provider}|${u}|${model}|${d}`));
                }
            }
            return out;
        };

        const isVectorProfileMatch = (ve, prof, cfg = MemoryEngine.CONFIG, expectedDim = 0) => {
            if (!ve || !ve.q8 || !Number(ve.dim)) return false;
            if (expectedDim > 0 && Number(ve.dim) !== Number(expectedDim)) return false;
            if (prof && ve.profileKey === prof) return true;
            const arayaKeys = arayaEmbeddingProfileKeysForCfg(cfg, ve.dim);
            if (ve.profileKey && arayaKeys.has(ve.profileKey)) return true;
            if (ve.arayaSource === true) {
                const emb = cfg?.embed || {};
                const curProvider = String(emb.provider || 'openai').trim().toLowerCase();
                const curModel = String(emb.model || '').trim().toLowerCase();
                const vecProvider = String(ve.arayaProvider || '').trim().toLowerCase();
                const vecModel = String(ve.arayaModel || '').trim().toLowerCase();
                if (vecProvider && vecModel) {
                    return vecProvider === curProvider && (!curModel || vecModel === curModel);
                }
                if (expectedDim > 0 && Number(ve.dim) === Number(expectedDim)) return true;
            }
            return false;
        };

        // ── 4-Axis Packet Schema & Parser ──
        const emptyPacket = (source = 'none') => ({
            source,
            partial: false,
            s: '',
            loc: '',
            time: '',
            cal: '',
            cast: [],
            axes: { E: [], W: [], N: [], P: [] },
            resolved: []
        });

        const hasValidPacket = (pkt) => {
            if (!pkt || pkt.source === 'none') return false;
            if (pkt.s || pkt.loc || pkt.time || pkt.cal) return true;
            if ((pkt.cast && pkt.cast.length) || (pkt.resolved && pkt.resolved.length)) return true;
            return AXES.some(a => Array.isArray(pkt.axes?.[a]) && pkt.axes[a].length > 0);
        };

        const formatAxisItem = (it) => {
            if (!it) return '';
            const key = String(it.key || '').trim();
            const text = String(it.text || '').trim();
            if (!text) return key;
            if (!key) return text;
            const nk = key.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
            const nt = text.toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
            if (nk.length >= 6 && nt.startsWith(nk)) return text;
            return `${key} | ${text}`;
        };

        const parseFlatPacket = (rawInput, opts = {}) => {
            const source = opts.source || 'llm';
            let txt = String(rawInput || '')
                .replace(/<thoughts?>[\s\S]*?<\/thoughts?>|<thinking>[\s\S]*?<\/thinking>|<reasoning>[\s\S]*?<\/reasoning>|<analysis>[\s\S]*?<\/analysis>/gi, '')
                .trim();
            if (!txt) return emptyPacket('none');
            let partial = false;
            const commentMatch = txt.match(/<!--\s*(?:ARAYA_PKT|LIBRA_PKT)([\s\S]*?)(?:-->|$)/i);
            if (commentMatch) {
                partial = !txt.includes('-->');
                txt = commentMatch[1].trim();
            } else if (!opts.allowBare) {
                return emptyPacket('none');
            } else {
                txt = txt.replace(/^```(?:[a-z0-9_-]+)?\s*/i, '').replace(/\s*```$/i, '').trim();
            }
            const pkt = emptyPacket(source);
            pkt.partial = partial;
            const lines = txt.split(/\r?\n/);
            for (const rawLine of lines) {
                let line = rawLine.trim().replace(/^[-*•]+\s*/, '').replace(/^\*\*(.+?)\*\*/, '$1').trim();
                if (!line) continue;
                const m = line.match(/^([A-Za-z가-힣_]+)\s*:\s*(.*)$/);
                if (!m) {
                    if (pkt.s && line.length > 8 && !line.startsWith('<')) pkt.s += ' ' + line;
                    continue;
                }
                const tag = m[1].trim().toUpperCase();
                const val = m[2].trim();
                if (!val) continue;
                if (tag === 'S' || tag === 'SUMMARY') {
                    pkt.s = pkt.s ? `${pkt.s} ${val}` : val;
                } else if (tag === 'LOC') {
                    const segs = val.split('|').map(x => x.trim()).filter(Boolean);
                    for (const seg of segs) {
                        const sub = seg.match(/^(LOC|TIME|CAL|CAST)\s*:\s*(.*)$/i);
                        if (sub) {
                            const st = sub[1].toUpperCase();
                            const sv = sub[2].trim();
                            if (st === 'LOC') pkt.loc = sv;
                            else if (st === 'TIME') pkt.time = sv;
                            else if (st === 'CAL') pkt.cal = sv;
                            else if (st === 'CAST') pkt.cast.push(...sv.split(/[,;|、]/).map(x => x.trim()).filter(Boolean));
                        } else if (!pkt.loc) {
                            pkt.loc = seg;
                        }
                    }
                } else if (tag === 'TIME') {
                    pkt.time = val;
                } else if (tag === 'CAL') {
                    pkt.cal = val;
                } else if (tag === 'CAST') {
                    pkt.cast.push(...val.split(/[,;|、]/).map(x => x.trim()).filter(Boolean));
                } else if (tag === 'RESOLVED') {
                    pkt.resolved.push(...val.split(/[,;|、]/).map(x => x.trim()).filter(Boolean));
                } else {
                    let axis = null;
                    if (tag === 'E' || tag === 'ENTITY' || tag === 'CHARACTER') axis = 'E';
                    else if (tag === 'W' || tag === 'WORLD' || tag === 'LOCATION') axis = 'W';
                    else if (tag === 'N' || tag === 'NARRATIVE' || tag === 'EVENT') axis = 'N';
                    else if (tag === 'P' || tag === 'PLANNER' || tag === 'HOOK' || tag === 'GOAL') axis = 'P';
                    if (axis) {
                        const pipeIdx = val.indexOf('|');
                        let key = '';
                        let text = '';
                        if (pipeIdx > 0) {
                            key = val.slice(0, pipeIdx).trim();
                            text = val.slice(pipeIdx + 1).trim();
                        } else {
                            const colIdx = val.indexOf(':');
                            if (colIdx >= 1 && colIdx <= 35) {
                                key = val.slice(0, colIdx).trim();
                                text = val.slice(colIdx + 1).trim();
                            } else {
                                text = val;
                                key = val.slice(0, 24).trim();
                            }
                        }
                        if (text) pkt.axes[axis].push({ key, text });
                    }
                }
            }
            pkt.cast = [...new Set(pkt.cast.filter(Boolean))];
            pkt.resolved = [...new Set(pkt.resolved.filter(Boolean))];
            return hasValidPacket(pkt) ? pkt : emptyPacket('none');
        };

        const formatFlatPacket = (pkt) => {
            if (!pkt || !hasValidPacket(pkt)) return '';
            const out = [];
            if (pkt.s) out.push(`S: ${pkt.s}`);
            const meta = [];
            if (pkt.loc) meta.push(`LOC: ${pkt.loc}`);
            if (pkt.time) meta.push(`TIME: ${pkt.time}`);
            if (pkt.cal) meta.push(`CAL: ${pkt.cal}`);
            if (pkt.cast?.length) meta.push(`CAST: ${pkt.cast.join(', ')}`);
            if (meta.length) out.push(meta.join(' | '));
            for (const a of AXES) {
                for (const it of (pkt.axes?.[a] || [])) {
                    out.push(`${a}: ${formatAxisItem(it)}`);
                }
            }
            if (pkt.resolved?.length) out.push(`RESOLVED: ${pkt.resolved.join(', ')}`);
            return out.join('\n');
        };

        // ── Emotion Lite (7-emotion KO/EN/JA) ──
        const EMO_LEX = {
            affection: ['사랑', '좋아', '애정', '따뜻', '포옹', '안아', '입맞춤', '키스', '고마', '소중', 'love', 'affection', 'kiss', 'hug', 'warm', 'cherish'],
            joy: ['기쁨', '기쁘', '행복', '웃', '미소', '환하', '즐거', '신나', '안도', '다행', 'happy', 'joy', 'smile', 'laugh', 'relief', 'delight'],
            sadness: ['슬프', '눈물', '울', '서럽', '우울', '상실', '그리움', '허무', '아프', 'sad', 'tears', 'cry', 'grief', 'sorrow', 'lonely'],
            fear: ['두렵', '무섭', '공포', '불안', '긴장', '떨리', '위험', '공황', 'fear', 'afraid', 'scared', 'terror', 'panic', 'anxious'],
            surprise: ['놀라', '충격', '깜짝', '경악', '예상밖', '뜻밖', 'surprise', 'shock', 'gasp', 'astonish', 'sudden'],
            anger: ['화나', '분노', '짜증', '노려', '적대', '증오', '살의', '격분', 'angry', 'rage', 'fury', 'hate', 'furious', 'glare'],
            disgust: ['혐오', '역겹', '구역', '경멸', '불쾌', '징그', 'disgust', 'revulsion', 'contempt', 'nausea', 'sick']
        };
        const EMO_PRIO = [['affection', 1.2], ['joy', 1.0], ['sadness', 1.0], ['fear', 1.0], ['surprise', 0.9], ['anger', 0.9], ['disgust', 1.0]];
        const EMO_NEG_RE = /(?:않|아니|못|없|not\s+|never\s+|no\s+)/i;

        const analyzeEmotionLite = (text) => {
            const src = String(text || '').toLowerCase();
            if (!src) return { dominant: 'neutral', intensity: 0, scores: {} };
            const scores = {};
            let total = 0;
            for (const [emo, prio] of EMO_PRIO) {
                let sc = 0;
                for (const w of (EMO_LEX[emo] || [])) {
                    const isAscii = /^[a-z]+$/.test(w);
                    let idx = src.indexOf(w);
                    while (idx >= 0) {
                        const prev = idx > 0 ? src[idx - 1] : ' ';
                        const next = idx + w.length < src.length ? src[idx + w.length] : ' ';
                        const boundaryOk = !isAscii || (!/[a-z]/.test(prev) && !/[a-z]/.test(next));
                        const ctx = src.slice(Math.max(0, idx - 10), Math.min(src.length, idx + w.length + 10));
                        if (boundaryOk && !EMO_NEG_RE.test(ctx)) {
                            sc += prio;
                        }
                        idx = src.indexOf(w, idx + w.length);
                    }
                }
                if (sc > 0) {
                    scores[emo] = Number(sc.toFixed(2));
                    total += sc;
                }
            }
            if (!total) return { dominant: 'neutral', intensity: 0, scores: {} };
            const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
            const top = ranked[0];
            const second = ranked[1];
            const divBonus = second ? Math.min(0.15, (second[1] / Math.max(top[1], 1)) * 0.15) : 0;
            return {
                dominant: top[0],
                intensity: Math.min(1, Number(((total / 5) + divBonus).toFixed(2))),
                scores
            };
        };

        // ── Story Clock & Custom Calendar Engine (ARAYA v0.4 port) ──
        const STORY_CLOCK_HEADER_RE = /\d{4}[-./]\d{1,2}[-./]\d{1,2}[^\S\n]*(?:\([^)\n]{1,18}\))?[·|,\s]*(?:오전|오후|아침|점심|저녁|밤|새벽|AM|PM)?[^\S\n]*\d{1,2}:\d{2}(?:[^\S\n]*(?:AM|PM))?|\b\d{1,2}\/\d{1,2}\|[^|\n]{1,12}\|[^\S\n]*(?:AM|PM)?[^\S\n]*\d{1,2}:\d{2}|(?:(?:기원전|BCE?|음력|[가-힣A-Za-z]{1,8}(?:력|기원|연호|년호))\s*)?(?:\d{1,4}\s*년[^\S\n]*)?(?:\d{1,2}\s*월|[가-힣]{1,5}월)[^\S\n]*(?:\d{1,2}\s*일|초[가-힣]{1,2}|보름)[^\S\n]*(?:\([^)\n]{1,18}\))?(?:[·|,\s]*(?:오전|오후|아침|점심|저녁|밤|새벽)?[^\S\n]*\d{1,2}(?::\d{2}|시(?:[^\S\n]*\d{1,2}분)?)?)?/i;
        const PART_OF_DAY = [
            [/한밤중|자정|midnight/i, 0, 119, '자정 무렵'],
            [/새벽|동틀|dawn/i, 0, 359, '새벽'],
            [/아침|morning/i, 360, 599, '아침'],
            [/오전|forenoon/i, 360, 719, '오전'],
            [/점심|정오|한낮|noon|midday/i, 660, 839, '점심'],
            [/오후|afternoon/i, 720, 1079, '오후'],
            [/저녁|황혼|노을|dusk|sunset|evening/i, 1020, 1259, '저녁'],
            [/심야|늦은\s*밤|late\s*night/i, 1320, 1439, '심야'],
            [/밤|night/i, 1140, 1439, '밤'],
            [/낮|daytime/i, 600, 1019, '낮']
        ];
        const KOR_NUM = { 한: 1, 하루: 1, 두: 2, 이틀: 2, 세: 3, 사흘: 3, 네: 4, 나흘: 4, 다섯: 5, 닷새: 5, 여섯: 6, 엿새: 6, 일곱: 7, 이레: 7, 여덟: 8, 여드레: 8, 아홉: 9, 열: 10, 열흘: 10, 몇: 3, 며칠: 3, 수: 3 };
        const GREG_WD = ['일', '월', '화', '수', '목', '금', '토'];
        const WD_KO = '일월화수목금토';
        const WD_JP = '日月火水木金土';
        const LUNAR_D = { 초하루: 1, 초이틀: 2, 초사흘: 3, 초나흘: 4, 초닷새: 5, 초엿새: 6, 초이레: 7, 초여드레: 8, 초아흐레: 9, 초열흘: 10, 보름: 15 };
        const NON_CMON = /^(?:정|동짓달|섣달|세|개|매|반|내|전|익|당|작|연|생|대|만|초|한|두|세|네|몇|수|이|그|저)월$/;
        const eMod = (a, n) => ((a % n) + n) % n;
        const spL = (v) => String(v ?? '').split(/[,/]+/).map(x => x.trim()).filter(Boolean);
        const mkCal = (c) => {
            const ms = Array.isArray(c.months) && c.months.length
                ? c.months.map((m, i) => (typeof m === 'object' ? { name: String(m.name || '').trim() || `${i + 1}월`, days: Math.max(1, +m.days || 30) } : { name: c.monthNames?.[i] || `${i + 1}월`, days: Math.max(1, +m || 30) }))
                : Array.from({ length: clampNumber(c.monthCount, 1, 60, 12) }, (_, i) => ({ name: c.monthNames?.[i] || `${i + 1}월`, days: clampNumber(c.daysPerMonth, 1, 200, 30) }));
            const w = Array.isArray(c.weekdays) ? c.weekdays.map(x => String(x || '').trim()).filter(Boolean) : (typeof c.weekdays === 'string' ? spL(c.weekdays) : GREG_WD);
            const e = c.epoch || {};
            return {
                name: String(c.name || '').trim() || '작중력',
                era: c.era !== undefined ? String(c.era || '').trim() : (String(c.name || '').trim() || '작중력'),
                yearDir: (c.yearDir < 0 || c.reverse) ? -1 : 1,
                months: ms,
                yearDays: ms.reduce((s, x) => s + x.days, 0),
                weekdays: w,
                epoch: { y: Number.isFinite(+e.y) ? +e.y : 1, m: clampNumber(e.m, 1, ms.length, 1), d: clampNumber(e.d, 1, 200, 1), wd: Math.max(0, +e.wd || 0) },
                ...(c.inferred ? { inferred: true } : {})
            };
        };
        const parseCalendarSpec = (sp) => {
            if (!sp) return null;
            if (typeof sp === 'object' && sp.months) return mkCal(sp);
            const s = String(sp || '').trim();
            if (!s || /^(gregorian|그레고리력?|서력|양력|default)$/i.test(s)) return null;
            if (/^(음력|lunar)$/i.test(s)) return mkCal({ name: '음력', era: '음력', months: [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29] });
            if (/^(기원전|bc|bce)$/i.test(s)) return mkCal({ name: '기원전', era: '기원전', yearDir: -1, months: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] });
            if (/^(360|fantasy|판타지)$/i.test(s)) return mkCal({ name: '판타지력', era: '' });
            if (s[0] === '{') {
                try { const o = JSON.parse(s); if (o && (o.months || o.weekdays || o.name)) return mkCal(o); } catch (_) {}
            }
            const o = { name: '', yearDir: 1, months: Array(12).fill(30), weekdays: GREG_WD, epoch: { y: 1, m: 1, d: 1, wd: 0 } };
            for (const g of s.split('|').map(x => x.trim()).filter(Boolean)) {
                let m; let x;
                if (/^(?:역행|reverse|bc|bce)$/i.test(g)) o.yearDir = -1;
                else if (/^(?:연호없음|무연호)$/i.test(g)) o.era = '';
                else if ((m = g.match(/^(?:월|months?)\s*[:=]\s*(.+)$/i))) {
                    const mv = String(m[1] || '').trim();
                    o.months = (x = mv.match(/^(\d{1,3})\s*[x×*]\s*(\d{1,2})$/i))
                        ? Array(clampNumber(x[2], 1, 60, 12)).fill(clampNumber(x[1], 1, 200, 30))
                        : spL(mv).map(v => ((x = v.match(/^(.+?)\s*[:=]\s*(\d{1,3})$/)) ? { name: String(x[1]).trim(), days: clampNumber(x[2], 1, 200, 30) } : (/^\d+$/.test(v) ? +v : { name: v, days: 30 })));
                } else if ((m = g.match(/^(?:요일|주기|weekdays?|cycles?)\s*[:=]\s*(.+)$/i))) {
                    const wv = String(m[1] || '').trim();
                    o.weekdays = /^(?:없음|none)$/i.test(wv) ? [] : wv;
                } else if ((m = g.match(/^(?:기준|epoch)\s*[:=]\s*(-?\d+)[-.](\d+)[-.](\d+)(?:=(\d+))?$/i))) {
                    o.epoch = { y: +m[1], m: +m[2], d: +m[3], wd: +(m[4] || 0) };
                } else if (!o.name) o.name = g;
            }
            return mkCal(o);
        };
        const calOff = (c, m, d) => c.months.slice(0, m - 1).reduce((s, x) => s + x.days, d - 1);
        const calToDayIdx = (c, y, m, d) => (c.yearDir < 0 ? c.epoch.y - y : y - c.epoch.y) * c.yearDays + calOff(c, m, d) - calOff(c, c.epoch.m, c.epoch.d);
        const dayIdxToCal = (c, di) => {
            const e = c.epoch;
            const tot = di + calOff(c, e.m, e.d);
            const yd = Math.floor(tot / c.yearDays);
            let r = eMod(tot, c.yearDays);
            let m = 1;
            for (let i = 0; i < c.months.length; i += 1) {
                if (r < c.months[i].days) { m = i + 1; break; }
                r -= c.months[i].days;
            }
            return { y: c.yearDir < 0 ? e.y - yd : e.y + yd, m, d: r + 1, mName: c.months[m - 1]?.name || `${m}월` };
        };
        const extractWeekday = (s, c = null) => {
            const t = String(s || '').trim();
            if (!t) return null;
            if (c?.weekdays?.length) {
                const h = [...c.weekdays.entries()].filter(([, n]) => n).sort((a, b) => b[1].length - a[1].length)
                    .find(([, n]) => new RegExp(`(?:^|[\\s·|((\\[/,])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[\\s·|)\\]/,])`).test(t));
                if (h) return { idx: h[0], names: c.weekdays };
            }
            let m;
            if ((m = t.match(/([일월화수목금토])요일|([日月火水木金土])曜日|\(\s*([일월화수목금토日月火水木金土])\s*(?:요일|曜日)?(?:\s*[·|,/\s]\s*\d+\s*(?:일\s*차|日\s*目))?\s*\)/))) {
                const ch = m[1] || m[2] || m[3];
                const i = WD_KO.indexOf(ch);
                return { idx: i >= 0 ? i : WD_JP.indexOf(ch), names: GREG_WD };
            }
            if ((m = t.match(/\b(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/i))) {
                return { idx: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].toLowerCase()), names: GREG_WD };
            }
            return null;
        };
        const resolveWeekday = (st, c = null, wA = null) => {
            if (!st) return '';
            const d = Math.floor(st.s / DAY_MIN);
            if (wA?.names?.length) return wA.names[eMod(d - wA.dayIdx + wA.wdIdx, wA.names.length)];
            if (c) return c.weekdays?.length ? c.weekdays[eMod(d + (c.epoch?.wd || 0), c.weekdays.length)] : '';
            return st.ax === 'abs' ? GREG_WD[new Date(d * DAY_MIN * 60000).getUTCDay()] : '';
        };
        const formatCalendarDate = (c, di, o = null) => {
            const x = dayIdxToCal(c, di);
            const rp = c.yearDir < 0 && x.y <= 0;
            const b = o?.noYear ? `${x.mName} ${x.d}일` : `${rp ? '기원후 ' : (c.era ? `${c.era} ` : '')}${rp ? 1 - x.y : x.y}년 ${x.mName} ${x.d}일`;
            const w = o?.withWeekday ? resolveWeekday({ ax: 'cal', s: di * DAY_MIN }, c, o.wdAnchor) : '';
            return w ? `${b} (${w})` : b;
        };
        const inferCal = (raw, cur = null) => {
            const s = String(raw || '').trim();
            const eM = s.match(/^(기원전|BCE?|음력|[가-힣A-Za-z]{1,8}(?:력|기원|연호|년호))(?=\s)/i);
            const nM = s.match(/(?:^|[\s년])([가-힣]{1,5}월)(?=\s*(?:\d{1,2}\s*일|초|보름))/);
            const nm = nM && !NON_CMON.test(nM[1]) ? nM[1] : '';
            const dm = s.match(/(?:(\d{1,2})\s*월|[가-힣]{1,5}월)\s*(\d{1,2})\s*일?/);
            const mo = +(dm?.[1] || 0);
            const d = +(dm?.[2] || 0);
            if (!s || (!eM && !nm && mo <= 12 && d <= 31)) return null;
            if (eM && /^음력$/i.test(eM[1])) return cur?.name === '음력' ? cur : parseCalendarSpec('음력');
            if (eM && /^(기원전|BCE?)$/i.test(eM[1])) return cur?.name === '기원전' ? cur : parseCalendarSpec('기원전');
            const era = eM ? String(eM[1]).trim() : (cur?.era || cur?.name || '작중력');
            if (!cur) return mkCal({ name: era, era, months: nm ? [{ name: nm, days: Math.max(30, d) }] : Array(Math.max(12, mo)).fill(Math.max(30, d)), inferred: true });
            if (!cur.inferred) return cur;
            const ms = cur.months.map(x => ({ ...x }));
            let ch = Boolean(eM && !cur.era);
            if (nm && !ms.some(x => x.name === nm)) { ms.push({ name: nm, days: Math.max(30, d) }); ch = true; }
            while (mo > ms.length) { ms.push({ name: `${ms.length + 1}월`, days: 30 }); ch = true; }
            const ti = mo > 0 ? mo - 1 : ms.findIndex(x => x.name === nm);
            if (ti >= 0 && d > ms[ti].days) { ms[ti].days = d; ch = true; }
            return ch ? mkCal({ ...cur, era: cur.era || era, months: ms, inferred: true }) : cur;
        };
        const absMin = (y, mo, d, h = 0, mi = 0) => {
            if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
            const dt = new Date(Date.UTC(2000, 0, 1));
            dt.setUTCFullYear(y, mo - 1, d);
            dt.setUTCHours(h, mi, 0, 0);
            return (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) ? null : Math.floor(dt.getTime() / 60000);
        };
        const relOffsetMinutes = (s, yD = 365) => {
            if (/다음\s*날|이튿날|익일|next\s*day|following\s*day|tomorrow|내일/i.test(s)) return DAY_MIN;
            if (/전날|전일|어제|previous\s*day|yesterday/i.test(s)) return -DAY_MIN;
            if (/같은\s*날|당일|그날|same\s*day|유지|same/i.test(s)) return 0;
            const kd = s.match(/(하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|열흘|며칠)\s*(후|뒤|만에|지나|째|가\s*지나)/);
            if (kd) return (KOR_NUM[kd[1]] ?? 1) * DAY_MIN;
            const m = s.match(/(\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇|수)\s*(분|시간|일|주일?|달|개월|년|minutes?|hours?|days?|weeks?|months?|years?)\s*(후|뒤|만에|지나|later|after)/i);
            if (m) {
                const n = /^\d+$/.test(m[1]) ? +m[1] : (KOR_NUM[m[1]] ?? 1);
                const u = m[2].toLowerCase();
                const f = [['분', 1], ['minute', 1], ['시간', 60], ['hour', 60], ['일', DAY_MIN], ['day', DAY_MIN], ['주', 7 * DAY_MIN], ['week', 7 * DAY_MIN], ['달', 30 * DAY_MIN], ['개월', 30 * DAY_MIN], ['month', 30 * DAY_MIN]].find(([k]) => u.startsWith(k));
                return n * (f ? f[1] : yD * DAY_MIN);
            }
            return /직후|잠시\s*(후|뒤)|얼마\s*(후|뒤)|곧이어|shortly|moments?\s*later/i.test(s) ? 30 : null;
        };
        const todMin = (m) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN;
        const formatStoryTime = (t, cal = null, opts = null) => {
            if (!t) return '불명';
            const p2 = n => String(n).padStart(2, '0');
            const ck = m => `${p2(Math.floor(todMin(m) / 60))}:${p2(todMin(m) % 60)}`;
            const ds = m => (t.ax === 'rel'
                ? `${Math.floor(m / DAY_MIN) + 1}일차`
                : ((t.ax === 'cal' && cal)
                    ? formatCalendarDate(cal, Math.floor(m / DAY_MIN), { noYear: Boolean(t.ny) })
                    : (() => { const d = new Date(m * 60000); const md = `${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; return t.ny ? md : `${d.getUTCFullYear()}-${md}`; })()));
            let out = ds(t.s);
            if (t.p === 'minute') out = t.s === t.e ? `${out} ${ck(t.s)}` : `${out} ${ck(t.s)} → ${ck(t.e)}`;
            else if (t.p === 'hour') out = `${out} ${Math.floor(todMin(t.s) / 60)}시경`;
            else if (t.p === 'part') {
                const h = PART_OF_DAY.find(([, a, b]) => a === todMin(t.s) && b === todMin(t.e));
                out = `${out} ${h ? h[3] : `${ck(t.s)}~${ck(t.e)}`}`;
            } else if (t.p === 'day' && t.e - t.s >= 2 * DAY_MIN) {
                out = `${out} ~ ${ds(t.e)}`;
            }
            if (opts?.withWeekday) {
                const wd = resolveWeekday(t, cal, opts.wdAnchor);
                if (wd) out += ` (${wd})`;
            }
            return out;
        };
        const parseTimeExpression = (raw, base = null, cal = null) => {
            const s = String(raw || '').trim();
            if (!s || /^(불명|미상|알\s*수\s*없음|모름|없음|unknown|n\/?a|\?+|-+)$/i.test(s)) return null;
            if (/^(유지|same|계속)$/i.test(s) && base) return { st: { ...base }, isRelative: true, isSame: true };
            const ic = inferCal(s, cal);
            const ec = ic || cal;
            const wdHit = extractWeekday(s, ec);
            let ny = false; let hr = null; let mn = 0; let cp = 0; let cm;
            if ((cm = s.match(/(\d{1,2}):(\d{2})/))) { hr = +cm[1]; mn = +cm[2]; cp = 1; }
            else if ((cm = s.match(/(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?/))) { hr = +cm[1]; mn = cm[2] ? +cm[2] : (cm[3] ? 30 : 0); cp = (cm[2] || cm[3]) ? 1 : 0; }
            else if ((cm = s.match(/\b(\d{1,2})\s*(am|pm)\b/i))) hr = +cm[1];
            if (hr !== null) {
                const pm = /오후|저녁|밤|\bpm\b/i.test(s);
                const am = /오전|새벽|아침|\bam\b/i.test(s);
                if (hr === 12 && /밤|자정|midnight/i.test(s)) hr = 0;
                else if (pm && hr < 12) hr += 12;
                if ((am && hr === 12) || hr === 24) hr = 0;
                if (hr > 23 || mn > 59) hr = null;
            }
            const pt = hr === null ? PART_OF_DAY.find(([re]) => re.test(s)) : null;
            let ax = ec ? 'cal' : 'abs';
            let ds = null;
            let m;
            let rel = false;
            const bY = ec ? (base?.ax === 'cal' ? dayIdxToCal(ec, Math.floor(base.s / DAY_MIN)).y : ec.epoch.y) : (base?.ax === 'abs' ? new Date(base.s * 60000).getUTCFullYear() : DEFAULT_YEAR);
            const toD = (y, mo, d) => (ec ? ((mo >= 1 && mo <= ec.months.length && d >= 1 && d <= ec.months[mo - 1].days) ? calToDayIdx(ec, y, mo, d) * DAY_MIN : null) : absMin(y, mo, d));
            const nm = ec?.months.map((x, i) => ({ n: x.name, i: i + 1 })).sort((a, b) => b.n.length - a.n.length).find(x => s.includes(x.n));
            const dw = Object.keys(LUNAR_D).find(k => s.includes(k));
            const yM = s.match(/(-?\d{1,4})\s*년/);
            if ((m = s.match(/(-?\d{1,4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/))) ds = toD(+m[1], +m[2], +m[3]);
            else if (nm) {
                const dm = s.slice(s.indexOf(nm.n) + nm.n.length).match(/^\s*(\d{1,2})\s*일?/);
                const d = dm ? +dm[1] : (dw ? LUNAR_D[dw] : null);
                if (d !== null) { ny = !yM && (base?.ax !== ax || Boolean(base.ny)); ds = toD(yM ? +yM[1] : bY, nm.i, d); }
            } else if ((m = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?/)) || (m = s.match(/(?:^|[^\d:])(\d{1,2})[-/](\d{1,2})(?![\d:])/))) {
                ny = !yM && (base?.ax !== ax || Boolean(base.ny));
                ds = toD(yM ? +yM[1] : bY, +m[1], +m[2]);
                if (!yM && ds !== null && base?.ax === ax && ds < base.s - Math.floor((ec?.yearDays || 365) * 0.5) * DAY_MIN) ds = toD(bY + (ec?.yearDir || 1), +m[1], +m[2]);
            } else if (ec && dw && (m = s.match(/(\d{1,2})\s*월/))) {
                ny = !yM && (base?.ax !== 'cal' || Boolean(base.ny));
                ds = toD(yM ? +yM[1] : bY, +m[1], LUNAR_D[dw]);
            }
            if (ds === null && (m = s.match(/(\d+)\s*일\s*차|(?:day|D)\s*\+?\s*(\d+)/i))) { ax = 'rel'; ds = (Math.max(1, +(m[1] ?? m[2])) - 1) * DAY_MIN; }
            const tag = t => (ny ? { ...t, ny: true } : t);
            if (ds === null && base) {
                const bD = base.e - todMin(base.e);
                const off = relOffsetMinutes(s, ec?.yearDays || 365);
                if (off !== null || hr !== null || pt) { rel = true; ny = Boolean(base.ny); }
                if (off !== null && (Math.abs(off) >= DAY_MIN || !off)) {
                    ax = base.ax;
                    ds = bD + Math.round(off / DAY_MIN) * DAY_MIN;
                    if (hr === null && !pt) return { st: tag({ ax, s: ds, e: ds + (Math.abs(off) >= 30 * DAY_MIN ? 7 * DAY_MIN : DAY_MIN) - 1, p: 'day' }), isRelative: rel, cal: ic, wdHit };
                } else if (off !== null) {
                    return { st: tag({ ax: base.ax, s: base.e + off, e: base.e + off + 59, p: 'hour' }), isRelative: rel, cal: ic, wdHit };
                } else if (hr !== null || pt) {
                    ax = base.ax;
                    ds = bD + (hr !== null ? hr * 60 + mn : pt[1]) < base.s - 60 ? bD + DAY_MIN : bD;
                }
            } else if (ds === null && !base && (hr !== null || pt)) {
                ax = 'rel';
                ds = 0;
                rel = true;
            }
            if (ds === null) return null;
            return {
                st: hr !== null
                    ? tag({ ax, s: ds + hr * 60 + mn, e: ds + hr * 60 + mn + (cp ? 0 : 59), p: cp ? 'minute' : 'hour' })
                    : (pt ? tag({ ax, s: ds + pt[1], e: ds + pt[2], p: 'part' }) : tag({ ax, s: ds, e: ds + DAY_MIN - 1, p: 'day' })),
                isRelative: rel,
                cal: ic,
                wdHit
            };
        };
        const computeStoryTimeline = (records = [], anchorDate = '', seed = null, calSpec = '') => {
            const anc = String(anchorDate || seed?.anchorDate || '').trim();
            const cs = String(calSpec || '').trim();
            let cal = parseCalendarSpec(cs) || (seed?.calendar ? parseCalendarSpec(seed.calendar) : null);
            let wdA = seed?.wdAnchor ? { ...seed.wdAnchor } : null;
            let cur = seed?.st || seed?.lastSt ? { ...(seed.st || seed.lastSt) } : null;
            if (cur && cal && cur.ax === 'abs') cur = null;
            if (!cur && anc) {
                const ap = (cal || /^\d{4}-\d{2}-\d{2}$/.test(anc)) ? parseTimeExpression(anc, null, cal) : null;
                if (ap?.st) {
                    cur = ap.st;
                    if (ap.cal && !cs) cal = ap.cal;
                }
            }
            let fRef = cur && cur.ax !== 'rel' && !cur.ny ? cur : null;
            const res = [];
            for (const rec of records) {
                if (!cs && String(rec?.packet?.cal || '').trim()) cal = parseCalendarSpec(rec.packet.cal) || cal;
                const pt = String(rec?.packet?.time || '').trim();
                const fallbackMatch = !pt ? String(rec?.rawA || '').match(STORY_CLOCK_HEADER_RE) : null;
                const raw = pt || (fallbackMatch ? fallbackMatch[0] : '');
                let dc = false;
                let pr = raw ? parseTimeExpression(raw, cur, cal) : null;
                if (pr?.cal && !cs) cal = pr.cal;
                if (pr?.st) {
                    if (cur && cur.ax === pr.st.ax && !cur.ny && cur.ax !== 'rel' && !pr.st.ny && pr.st.s < cur.s - 60) {
                        dc = true;
                        pr = null;
                    } else {
                        cur = pr.st;
                        if (!fRef && cur.ax !== 'rel' && !cur.ny) fRef = cur;
                        if (pr.wdHit && !wdA) wdA = { dayIdx: Math.floor(cur.s / DAY_MIN), wdIdx: pr.wdHit.idx, names: pr.wdHit.names, ax: cur.ax };
                    }
                }
                res.push({ rec, st: cur ? { ...cur } : null, inherited: !pr && Boolean(cur), dateConflict: dc, display: cur ? formatStoryTime(cur, cal) : (raw || '불명') });
            }
            if (fRef) {
                const aAx = fRef.ax;
                const aIdx = res.findIndex(e => e.st?.ax === aAx && !e.st.ny);
                if (aIdx > 0) {
                    const aDay = fRef.s - todMin(fRef.s);
                    const pe = res[aIdx - 1];
                    const aRel = (pe?.st?.ax === 'rel' ? Math.floor(pe.st.s / DAY_MIN) : 0) + (pe?.st?.ax === 'rel' && todMin(fRef.s) < todMin(pe.st.s) - 60 ? 1 : 0);
                    if (wdA?.ax === 'rel') { wdA.dayIdx = Math.floor(aDay / DAY_MIN) + (wdA.dayIdx - aRel); wdA.ax = aAx; }
                    for (let i = 0; i < aIdx; i += 1) {
                        const e = res[i];
                        if (e.st?.ax === 'rel') {
                            const sh = aDay + (Math.floor(e.st.s / DAY_MIN) - aRel) * DAY_MIN;
                            e.st = { ax: aAx, s: sh + todMin(e.st.s), e: sh + todMin(e.st.e), p: e.st.p };
                            e.display = formatStoryTime(e.st, cal);
                        }
                    }
                }
            }
            const confMap = { minute: 1, hour: 0.95, part: 0.85, day: 0.75, unknown: 0.25 };
            for (const e of res) {
                e.rec.computedTime = {
                    display: e.display,
                    st: e.st,
                    weekday: resolveWeekday(e.st, cal, wdA),
                    inherited: e.inherited,
                    dateConflict: e.dateConflict,
                    confidence: e.st ? (confMap[e.st.p] || 0.35) : 0.15
                };
            }
            const lat = res[res.length - 1];
            return lat ? { display: lat.display, st: lat.st, lastSt: lat.st, weekday: resolveWeekday(lat.st, cal, wdA), calendar: cal, wdAnchor: wdA, anchorDate: anc, updatedAt: Date.now() } : null;
        };

        const computeEpisodeTimeRange = (turnRecs = []) => {
            const vals = turnRecs.map(r => String(r?.computedTime?.display || r?.packet?.time || '').trim()).filter(v => v && v !== '불명');
            if (!vals.length) return '';
            return vals[0] === vals[vals.length - 1] ? vals[0] : `${vals[0]} ~ ${vals[vals.length - 1]}`;
        };

        // ── Entity Alias Index (Union-Find + KO/EN matching) ──
        const KR_COMP_SUR = /^(?:남궁|황보|제갈|사공|선우|서문|독고|동방)/;
        const normalizeIdToken = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const getKoreanShortName = (name) => {
            const raw = String(name || '').trim();
            if (!/^[가-힣]{3,5}$/.test(raw)) return '';
            const m = raw.match(KR_COMP_SUR);
            return m ? raw.slice(m[0].length) : (raw.length === 3 ? raw.slice(1) : '');
        };

        const buildEntityAliasIndex = (records = [], episodes = [], extraNames = []) => {
            const names = new Set();
            const addName = (n) => {
                const t = String(n || '').replace(/\s*\([^)]{1,18}\)\s*$/g, '').trim();
                if (t && t.length <= 40) names.add(t);
            };
            extraNames.forEach(addName);
            for (const r of records) {
                (r?.packet?.cast || []).forEach(addName);
                (r?.packet?.axes?.E || []).forEach(it => addName(String(it?.key || '').split(/[.:>]/)[0]));
            }
            for (const ep of episodes) {
                (ep?.packet?.cast || []).forEach(addName);
                (ep?.packet?.axes?.E || []).forEach(it => addName(String(it?.key || '').split(/[.:>]/)[0]));
            }
            const list = [...names];
            const parent = list.map((_, i) => i);
            const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
            const unite = (a, b) => {
                const ra = find(a);
                const rb = find(b);
                if (ra !== rb) parent[rb] = ra;
            };
            const sigMap = new Map();
            const shortMap = new Map();
            list.forEach((raw, idx) => {
                const tok = normalizeIdToken(raw);
                if (!tok) return;
                if (sigMap.has(tok)) unite(sigMap.get(tok), idx);
                else sigMap.set(tok, idx);
                const koShort = getKoreanShortName(raw);
                if (koShort && koShort.length >= 2) {
                    if (!shortMap.has(koShort)) shortMap.set(koShort, []);
                    shortMap.get(koShort).push(idx);
                }
            });
            for (const [sh, idxs] of shortMap.entries()) {
                if (idxs.length === 1 && sigMap.has(normalizeIdToken(sh))) {
                    unite(idxs[0], sigMap.get(normalizeIdToken(sh)));
                }
            }
            const groups = new Map();
            list.forEach((raw, idx) => {
                const r = find(idx);
                if (!groups.has(r)) groups.set(r, []);
                groups.get(r).push(raw);
            });
            const aliasToCanon = new Map();
            const canonAliases = new Map();
            for (const grp of groups.values()) {
                const canon = grp.slice().sort((a, b) => b.length - a.length)[0];
                const uniq = [...new Set(grp)];
                canonAliases.set(canon, uniq);
                for (const a of uniq) aliasToCanon.set(normalizeIdToken(a), canon);
            }
            return {
                canonOf: (name) => aliasToCanon.get(normalizeIdToken(name)) || String(name || '').trim(),
                aliasesOf: (canon) => canonAliases.get(canon) || [canon],
                canons: () => [...canonAliases.keys()],
                toPlainObject: () => Object.fromEntries(canonAliases.entries())
            };
        };

        // ── Lifecycle (Superseding + Open Hook Resolution + Stale Pruning) ──
        const buildMemoryLifecycle = (records = [], episodes = [], opts = {}) => {
            const latestAxisPos = new Map();
            const openHooks = [];
            const resolvedSet = new Set();
            const pruneStale = opts?.pruneStaleHooks !== false;
            const maxTurnIdx = records.reduce((mx, r) => Math.max(mx, Number(r?.turnIdx || 0)), 0);

            records.forEach((rec, idx) => {
                for (const r of (rec?.packet?.resolved || [])) {
                    resolvedSet.add(normalizeIdToken(r));
                }
                for (const ax of ['E', 'W', 'N']) {
                    for (const it of (rec?.packet?.axes?.[ax] || [])) {
                        const key = `${ax}:${normalizeIdToken(it.key || it.text)}`;
                        latestAxisPos.set(key, idx);
                    }
                }
                for (const p of (rec?.packet?.axes?.P || [])) {
                    openHooks.push({
                        recId: rec.id,
                        turnIdx: rec.turnIdx,
                        key: String(p.key || '').trim(),
                        text: String(p.text || '').trim()
                    });
                }
            });
            for (const ep of episodes) {
                for (const r of (ep?.packet?.resolved || [])) {
                    resolvedSet.add(normalizeIdToken(r));
                }
            }
            const unresolvedHooks = openHooks.filter((h) => {
                const nk = normalizeIdToken(h.key);
                const nt = normalizeIdToken(h.text);
                for (const res of resolvedSet) {
                    if (!res) continue;
                    if (nk && (nk.includes(res) || res.includes(nk))) return false;
                    if (nt && (nt.includes(res) || res.includes(nt))) return false;
                }
                if (pruneStale && (maxTurnIdx - Number(h.turnIdx || 0)) >= 3) {
                    const combined = `${h.key} ${h.text}`;
                    if (TRANSIENT_P_RE.test(combined) && !DURABLE_P_RE.test(combined)) return false;
                }
                return true;
            });
            return {
                latestAxisPos,
                openHooks: unresolvedHooks.slice(-10)
            };
        };

        // ── BM25F Lexical Tokenizer & Scorer ──
        const tokenizeSearchTerms = (text) => {
            const s = String(text || '').normalize('NFKC').toLowerCase();
            const tokens = [];
            const words = s.match(/[\p{L}\p{N}_]+/gu) || [];
            for (const w of words) {
                tokens.push(`w:${w}`);
                if (w.length >= 2) {
                    for (let i = 0; i < w.length - 1; i += 1) {
                        tokens.push(`g:${w.slice(i, i + 2)}`);
                    }
                }
            }
            return tokens;
        };

        const bm25ScoreDocs = (queryText, docs = []) => {
            const qTokens = [...new Set(tokenizeSearchTerms(queryText))];
            if (!qTokens.length || !docs.length) return docs.map(() => 0);
            const df = new Map();
            const docFieldTfs = [];
            let totalLen = 0;
            for (const doc of docs) {
                const fieldEntries = [];
                let dLen = 0;
                for (const f of (doc.fields || [])) {
                    const toks = tokenizeSearchTerms(f.text || '');
                    const tf = new Map();
                    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
                    dLen += toks.length;
                    fieldEntries.push({ w: Number(f.weight || 1), tf });
                }
                totalLen += dLen;
                const seenDoc = new Set();
                for (const fe of fieldEntries) {
                    for (const t of fe.tf.keys()) {
                        if (!seenDoc.has(t)) {
                            seenDoc.add(t);
                            df.set(t, (df.get(t) || 0) + 1);
                        }
                    }
                }
                docFieldTfs.push({ len: dLen, fields: fieldEntries });
            }
            const N = docs.length;
            const avgLen = Math.max(1, totalLen / N);
            const k1 = 1.2;
            const b = 0.75;
            return docFieldTfs.map((d) => {
                const norm = (1 - b) + b * (d.len / avgLen);
                let score = 0;
                for (const qt of qTokens) {
                    const dFreq = df.get(qt) || 0;
                    if (!dFreq) continue;
                    const idf = Math.log(1 + (N - dFreq + 0.5) / (dFreq + 0.5));
                    let weightedTf = 0;
                    for (const fe of d.fields) {
                        const c = fe.tf.get(qt) || 0;
                        if (c > 0) weightedTf += c * fe.w;
                    }
                    if (weightedTf > 0) {
                        score += idf * ((weightedTf * (k1 + 1)) / (weightedTf + k1 * norm));
                    }
                }
                return score;
            });
        };

        // ── Store Load / Save / Branch Inheritance / Legacy Migration ──
        const emptyChatStore = (chatKey, rawScopeId = '') => ({
            chatKey,
            rawScopeId: String(rawScopeId || '').trim() || chatKey,
            manifest: {
                schema: 'libra.mem.manifest.v1',
                chatKey,
                rawScopeId: String(rawScopeId || '').trim() || chatKey,
                updatedAt: Date.now(),
                activeChain: [],
                inheritedIds: [],
                chunkIds: [],
                recordToChunk: {},
                orchestratedTurnIds: [],
                totalRecords: 0,
                dormantCount: 0,
                lastSceneHead: null,
                nextEpisodeSeq: 1,
                storyClock: null,
                storyClockSeed: null,
                aliases: {},
                chatRegex: [],
                regexOff: [],
                cutter: { cutIndex: -1, removedIds: [], omittedCount: 0 },
                branchProbe: 'pending',
                legacyLoreMigrated: false,
                charName: '',
                personaName: '',
                arayaInherited: null,
                arayaChatCfg: null
            },
            recordsById: new Map(),
            vectorsById: new Map(),
            episodesById: new Map(),
            episodeVectorsById: new Map(),
            continuityState: null,
            stateCorrections: [],
            dirtyChunks: new Set(),
            dirtyVecChunks: new Set(),
            manifestDirty: false,
            episodesDirty: false,
            epVecDirty: false,
            stateDirty: false,
            correctionsDirty: false
        });

        const assignChunkForRecord = (store, recordId) => {
            const m = store.manifest;
            if (m.recordToChunk[recordId] !== undefined) return m.recordToChunk[recordId];
            let targetCid = m.chunkIds.length ? m.chunkIds[m.chunkIds.length - 1] : 0;
            const count = Object.values(m.recordToChunk).filter(cid => cid === targetCid).length;
            if (!m.chunkIds.length) m.chunkIds.push(0);
            else if (count >= CHUNK_SIZE) {
                targetCid = Math.max(...m.chunkIds) + 1;
                m.chunkIds.push(targetCid);
            }
            m.recordToChunk[recordId] = targetCid;
            return targetCid;
        };

        const markRecordDirty = (store, recordId, vectorDirty = false) => {
            const cid = assignChunkForRecord(store, recordId);
            store.dirtyChunks.add(cid);
            if (vectorDirty) store.dirtyVecChunks.add(cid);
            store.manifestDirty = true;
        };

        const normalizePacketFromExternal = (rawPkt) => {
            const src = rawPkt && typeof rawPkt === 'object' ? rawPkt : {};
            const base = emptyPacket(src.source || 'none');
            return {
                ...base,
                ...src,
                cast: Array.isArray(src.cast) ? src.cast.slice() : [],
                resolved: Array.isArray(src.resolved) ? src.resolved.slice() : [],
                axes: {
                    E: Array.isArray(src.axes?.E) ? src.axes.E.slice() : [],
                    W: Array.isArray(src.axes?.W) ? src.axes.W.slice() : [],
                    N: Array.isArray(src.axes?.N) ? src.axes.N.slice() : [],
                    P: Array.isArray(src.axes?.P) ? src.axes.P.slice() : []
                }
            };
        };

        const readArayaChatStore = async (arayaChatKey) => {
            const key = String(arayaChatKey || '').trim();
            const st = storage();
            if (!st || !key) return null;
            const vecSt = await localVecStorage();
            const arayaManifest = await readJson(st, arayaManifestKey(key));
            if (!arayaManifest || typeof arayaManifest !== 'object') return null;

            const cids = Array.isArray(arayaManifest.chunkIds) ? arayaManifest.chunkIds : [];
            const [chunkPairs, epDoc, epVecDoc, chatCfg, globalCfg, arayaReg] = await Promise.all([
                Promise.all(cids.map(async (cid) => [
                    await readJson(st, arayaChunkKey(key, cid)),
                    await readJson(vecSt, arayaVecKey(key, cid)) || (vecSt !== st ? await readJson(st, arayaVecKey(key, cid)) : null)
                ])),
                readJson(st, arayaEpisodesKey(key)),
                readJson(vecSt, arayaEpVecKey(key)) || (vecSt !== st ? await readJson(st, arayaEpVecKey(key)) : null),
                readJson(st, arayaChatCfgKey(key)),
                readJson(st, ARAYA_CFG_KEY),
                readJson(st, ARAYA_CHATS_KEY)
            ]);

            const recordsById = new Map();
            const vectorsById = new Map();
            const episodesById = new Map();
            const episodeVectorsById = new Map();

            const effArayaCfg = {
                ...(globalCfg && typeof globalCfg === 'object' ? globalCfg : {}),
                ...(chatCfg && typeof chatCfg === 'object' ? chatCfg : {})
            };
            const arayaProvider = String(effArayaCfg.embeddingProvider || '').trim().toLowerCase();
            const arayaModel = String(effArayaCfg.embeddingModel || '').trim();
            const embMeta = {
                arayaSource: true,
                ...(arayaProvider ? { arayaProvider } : {}),
                ...(arayaModel ? { arayaModel } : {})
            };

            for (const [ch, vDoc] of chunkPairs) {
                for (const rec of (Array.isArray(ch?.records) ? ch.records : [])) {
                    if (!rec?.id) continue;
                    const cloned = safeClone(rec);
                    cloned.packet = normalizePacketFromExternal(cloned.packet);
                    recordsById.set(cloned.id, cloned);
                }
                if (vDoc?.entries && typeof vDoc.entries === 'object') {
                    for (const [vid, v] of Object.entries(vDoc.entries)) {
                        if (v && v.q8 && Number(v.dim) > 0) {
                            vectorsById.set(vid, { ...safeClone(v), ...embMeta });
                        }
                    }
                }
            }

            for (const ep of (Array.isArray(epDoc?.episodes) ? epDoc.episodes : [])) {
                if (!ep?.id) continue;
                const clonedEp = safeClone(ep);
                clonedEp.packet = normalizePacketFromExternal(clonedEp.packet);
                episodesById.set(clonedEp.id, clonedEp);
            }
            if (epVecDoc?.entries && typeof epVecDoc.entries === 'object') {
                for (const [vid, v] of Object.entries(epVecDoc.entries)) {
                    if (v && v.q8 && Number(v.dim) > 0) {
                        episodeVectorsById.set(vid, { ...safeClone(v), ...embMeta });
                    }
                }
            }

            const clonedManifest = safeClone(arayaManifest);
            const liveRecs = [...recordsById.values()].filter(r => r && r.origin !== 'inherited' && Number.isFinite(Number(r.turnIdx)));
            const needsShift = liveRecs.length > 0 && Math.min(...liveRecs.map(r => Number(r.turnIdx))) === 0;
            if (needsShift) {
                for (const rec of liveRecs) {
                    rec.turnIdx = Number(rec.turnIdx) + 1;
                }
                for (const ep of episodesById.values()) {
                    if (!ep || ep.origin === 'inherited') continue;
                    if (Number.isFinite(Number(ep.startTurnIdx))) ep.startTurnIdx = Number(ep.startTurnIdx) + 1;
                    if (Number.isFinite(Number(ep.endTurnIdx))) ep.endTurnIdx = Number(ep.endTurnIdx) + 1;
                }
                if (clonedManifest.lastSceneHead && Number.isFinite(Number(clonedManifest.lastSceneHead.turnIdx))) {
                    clonedManifest.lastSceneHead.turnIdx = Number(clonedManifest.lastSceneHead.turnIdx) + 1;
                }
            }

            return {
                chatKey: key,
                label: String(arayaReg?.[key]?.label || clonedManifest.charName || key),
                manifest: clonedManifest,
                recordsById,
                vectorsById,
                episodesById,
                episodeVectorsById,
                chatCfg: chatCfg && typeof chatCfg === 'object' ? safeClone(chatCfg) : null,
                globalCfg: globalCfg && typeof globalCfg === 'object' ? safeClone(globalCfg) : null,
                zeroBasedShifted: needsShift
            };
        };

        const applyArayaDataToStore = (store, arayaData, options = {}) => {
            if (!store || !arayaData) return { imported: 0, episodes: 0, vectors: 0 };
            const m = store.manifest;
            const am = arayaData.manifest || {};
            const overwrite = options?.overwrite === true;

            if (overwrite) {
                store.recordsById.clear();
                store.vectorsById.clear();
                store.episodesById.clear();
                store.episodeVectorsById.clear();
                m.chunkIds = [];
                m.recordToChunk = {};
                m.activeChain = [];
                m.inheritedIds = [];
                m.orchestratedTurnIds = [];
            }

            let imported = 0;
            for (const [id, rec] of arayaData.recordsById.entries()) {
                const prev = store.recordsById.get(id);
                const vec = arayaData.vectorsById.get(id) || null;
                if (overwrite || !prev || !hasValidPacket(prev.packet)) {
                    store.recordsById.set(id, safeClone(rec));
                    if (vec && (overwrite || !store.vectorsById.has(id))) {
                        store.vectorsById.set(id, safeClone(vec));
                    }
                    markRecordDirty(store, id, Boolean(vec && store.vectorsById.has(id)));
                    imported += 1;
                } else if (vec && !store.vectorsById.has(id)) {
                    store.vectorsById.set(id, safeClone(vec));
                    markRecordDirty(store, id, true);
                }
            }

            let epCount = 0;
            for (const [eid, ep] of arayaData.episodesById.entries()) {
                if (overwrite || !store.episodesById.has(eid)) {
                    store.episodesById.set(eid, safeClone(ep));
                    store.episodesDirty = true;
                    epCount += 1;
                }
            }
            for (const [eid, epv] of arayaData.episodeVectorsById.entries()) {
                if (overwrite || !store.episodeVectorsById.has(eid)) {
                    store.episodeVectorsById.set(eid, safeClone(epv));
                    store.epVecDirty = true;
                }
            }

            const amActive = Array.isArray(am.activeChain) ? am.activeChain.filter(id => store.recordsById.has(id)) : [];
            if (overwrite || !m.activeChain.length) {
                m.activeChain = amActive;
            }
            const amInherited = Array.isArray(am.inheritedIds) ? am.inheritedIds : [];
            m.inheritedIds = [...new Set([...(overwrite ? [] : (m.inheritedIds || [])), ...amInherited])]
                .filter(id => store.recordsById.has(id));

            const activeSet = new Set([...m.inheritedIds, ...m.activeChain]);
            m.dormantCount = [...store.recordsById.keys()].filter(id => !activeSet.has(id)).length;
            if (overwrite || (!m.lastSceneHead && am.lastSceneHead)) {
                m.lastSceneHead = am.lastSceneHead ? safeClone(am.lastSceneHead) : null;
            }
            m.nextEpisodeSeq = Math.max(Number(m.nextEpisodeSeq || 1), Number(am.nextEpisodeSeq || 1));
            if (am.storyClock && (overwrite || !m.storyClock)) m.storyClock = safeClone(am.storyClock);
            if (am.storyClockSeed && (overwrite || !m.storyClockSeed)) m.storyClockSeed = safeClone(am.storyClockSeed);
            if (am.aliases && typeof am.aliases === 'object') m.aliases = { ...safeClone(am.aliases), ...(m.aliases || {}) };
            if (Array.isArray(am.chatRegex) && (overwrite || !m.chatRegex?.length)) m.chatRegex = safeClone(am.chatRegex);
            if (Array.isArray(am.regexOff) && (overwrite || !m.regexOff?.length)) m.regexOff = safeClone(am.regexOff);
            if (am.cutter && typeof am.cutter === 'object' && (overwrite || !m.cutter || Number(m.cutter.cutIndex) < 0)) {
                m.cutter = safeClone(am.cutter);
            }
            if (am.branchedFrom && !m.branchedFrom) m.branchedFrom = safeClone(am.branchedFrom);
            if (am.charName && !m.charName) m.charName = String(am.charName);
            if (am.personaName && !m.personaName) m.personaName = String(am.personaName);
            if (arayaData.chatCfg) m.arayaChatCfg = safeClone(arayaData.chatCfg);
            m.branchProbe = 'done';

            const summarizedLiveIds = [...store.recordsById.values()]
                .filter(r => r && r.origin !== 'inherited' && hasValidPacket(r.packet))
                .map(r => r.id);
            m.orchestratedTurnIds = [...new Set([
                ...(Array.isArray(m.orchestratedTurnIds) ? m.orchestratedTurnIds : []),
                ...summarizedLiveIds
            ])].slice(-600);

            m.arayaInherited = {
                sourcePrefix: ARAYA_PREFIX,
                sourceChatKey: arayaData.chatKey,
                inheritedAt: Date.now(),
                turns: store.recordsById.size,
                episodes: store.episodesById.size,
                vectors: store.vectorsById.size,
                episodeVectors: store.episodeVectorsById.size,
                zeroBasedShifted: Boolean(arayaData.zeroBasedShifted)
            };
            store.manifestDirty = true;
            reduceContinuityState(store, { scopeId: store.rawScopeId || store.chatKey, force: true });
            return {
                imported,
                episodes: epCount,
                vectors: store.vectorsById.size,
                episodeVectors: store.episodeVectorsById.size
            };
        };

        const loadChatStore = async (chatKey, rawScopeId = '', options = {}) => {
            if (chatsCache.has(chatKey)) return chatsCache.get(chatKey);
            if (storeLoadPromises.has(chatKey)) return storeLoadPromises.get(chatKey);
            const p = (async () => {
                const store = emptyChatStore(chatKey, rawScopeId);
                const st = storage();
                const vecSt = await localVecStorage();
                let hasLibraManifest = false;
                if (st) {
                    const manifest = await readJson(st, manifestKey(chatKey));
                    hasLibraManifest = Boolean(manifest && Array.isArray(manifest.chunkIds));
                    if (hasLibraManifest) {
                        store.manifest = {
                            ...store.manifest,
                            ...manifest,
                            orchestratedTurnIds: Array.isArray(manifest.orchestratedTurnIds) ? manifest.orchestratedTurnIds : [],
                            branchProbe: manifest.branchProbe || 'done'
                        };
                    }
                    const cids = Array.isArray(store.manifest.chunkIds) ? store.manifest.chunkIds : [];
                    const [chunkPairs, epDoc, epVecDoc, stateDoc, corrDoc] = await Promise.all([
                        Promise.all(cids.map(async (cid) => [
                            await readJson(st, chunkKey(chatKey, cid)),
                            await readJson(vecSt, vecKey(chatKey, cid)) || (vecSt !== st ? await readJson(st, vecKey(chatKey, cid)) : null)
                        ])),
                        readJson(st, episodesKey(chatKey)),
                        readJson(vecSt, epVecKey(chatKey)) || (vecSt !== st ? await readJson(st, epVecKey(chatKey)) : null),
                        readJson(st, stateKey(chatKey)),
                        readJson(st, correctionsKey(chatKey))
                    ]);
                    for (const [ch, vDoc] of chunkPairs) {
                        for (const rec of (Array.isArray(ch?.records) ? ch.records : [])) {
                            if (rec?.id) store.recordsById.set(rec.id, rec);
                        }
                        if (vDoc?.entries && typeof vDoc.entries === 'object') {
                            for (const [vid, v] of Object.entries(vDoc.entries)) {
                                if (v) store.vectorsById.set(vid, v);
                            }
                        }
                    }
                    for (const ep of (Array.isArray(epDoc?.episodes) ? epDoc.episodes : [])) {
                        if (ep?.id) store.episodesById.set(ep.id, ep);
                    }
                    if (epVecDoc?.entries && typeof epVecDoc.entries === 'object') {
                        for (const [vid, v] of Object.entries(epVecDoc.entries)) {
                            if (v) store.episodeVectorsById.set(vid, v);
                        }
                    }
                    if (stateDoc && stateDoc.schema === 'libra.continuity_state.v2') {
                        store.continuityState = stateDoc;
                    }
                    if (Array.isArray(corrDoc?.corrections)) {
                        store.stateCorrections = corrDoc.corrections;
                    }

                    const hasLibraValidData = hasLibraManifest && (
                        store.episodesById.size > 0 ||
                        [...store.recordsById.values()].some(r => hasValidPacket(r.packet))
                    );
                    if (!options?.skipArayaAutoTakeover && !store.manifest.arayaInherited && !arayaCheckedKeys.has(chatKey) && (!hasLibraManifest || !hasLibraValidData)) {
                        arayaCheckedKeys.add(chatKey);
                        const arayaData = await readArayaChatStore(chatKey).catch(() => null);
                        if (arayaData && (arayaData.recordsById.size > 0 || arayaData.episodesById.size > 0)) {
                            applyArayaDataToStore(store, arayaData, { overwrite: !hasLibraManifest });
                            await saveChatStore(store, arayaData.label || rawScopeId || chatKey);
                        }
                    }
                }
                chatsCache.set(chatKey, store);
                return store;
            })();
            storeLoadPromises.set(chatKey, p);
            try { return await p; } finally { storeLoadPromises.delete(chatKey); }
        };

        const saveChatStore = async (store, label = '') => {
            if (!store || !store.chatKey) return false;
            const prevQueue = storeSaveQueues.get(store.chatKey) || Promise.resolve();
            const task = prevQueue.catch(() => {}).then(async () => {
                const st = storage();
                const vecSt = await localVecStorage();
                if (!st) return false;
                const m = store.manifest;
                const chunkWrites = [...store.dirtyChunks].map((cid) => {
                    const recs = [];
                    for (const [id, rCid] of Object.entries(m.recordToChunk)) {
                        if (rCid === cid && store.recordsById.has(id)) recs.push(store.recordsById.get(id));
                    }
                    return writeJson(st, chunkKey(store.chatKey, cid), { chunkId: cid, records: recs });
                });
                store.dirtyChunks.clear();
                const vecWrites = vecSt ? [...store.dirtyVecChunks].map((cid) => {
                    const entries = {};
                    for (const [id, rCid] of Object.entries(m.recordToChunk)) {
                        if (rCid === cid && store.vectorsById.has(id)) entries[id] = store.vectorsById.get(id);
                    }
                    return writeJson(vecSt, vecKey(store.chatKey, cid), { chunkId: cid, entries });
                }) : [];
                store.dirtyVecChunks.clear();
                if (chunkWrites.length || vecWrites.length) {
                    await Promise.all([...chunkWrites, ...vecWrites]);
                }
                if (store.episodesDirty) {
                    await writeJson(st, episodesKey(store.chatKey), { episodes: [...store.episodesById.values()] });
                    store.episodesDirty = false;
                }
                if (store.epVecDirty && vecSt) {
                    const entries = {};
                    for (const [id, v] of store.episodeVectorsById.entries()) {
                        if (store.episodesById.has(id)) entries[id] = v;
                    }
                    await writeJson(vecSt, epVecKey(store.chatKey), { entries });
                    store.epVecDirty = false;
                }
                if (store.stateDirty && store.continuityState) {
                    await writeJson(st, stateKey(store.chatKey), store.continuityState);
                    store.stateDirty = false;
                }
                if (store.correctionsDirty) {
                    await writeJson(st, correctionsKey(store.chatKey), {
                        schema: 'libra.state_correction_store.v1',
                        corrections: Array.isArray(store.stateCorrections) ? store.stateCorrections : []
                    });
                    store.correctionsDirty = false;
                }
                if (store.manifestDirty) {
                    m.updatedAt = Date.now();
                    m.totalRecords = store.recordsById.size;
                    await writeJson(st, manifestKey(store.chatKey), m);
                    store.manifestDirty = false;
                    const reg = (await readJson(st, CHATS_KEY)) || {};
                    reg[store.chatKey] = {
                        label: label || reg[store.chatKey]?.label || store.chatKey,
                        rawScopeId: store.rawScopeId || m.rawScopeId || store.chatKey,
                        updatedAt: m.updatedAt,
                        activeCount: m.inheritedIds.length + m.activeChain.length,
                        dormantCount: m.dormantCount
                    };
                    await writeJson(st, CHATS_KEY, reg);
                }
                return true;
            });
            storeSaveQueues.set(store.chatKey, task);
            return task;
        };

        const inheritBranchMemory = async (store, liveTurns = []) => {
            const st = storage();
            const m = store.manifest;
            m.branchProbe = 'done';
            store.manifestDirty = true;
            if (!st || !liveTurns.length) return 0;
            const ids = liveTurns.map(t => t.chainHash);
            const [reg, arayaReg] = await Promise.all([
                readJson(st, CHATS_KEY).then(r => r || {}),
                readJson(st, ARAYA_CHATS_KEY).then(r => r || {})
            ]);
            let best = null;
            let bestLen = 0;
            for (const key of Object.keys(reg)) {
                if (key === store.chatKey) continue;
                const known = (chatsCache.get(key)?.manifest || await readJson(st, manifestKey(key)))?.recordToChunk;
                if (!known) continue;
                let n = 0;
                while (n < ids.length && known[ids[n]] !== undefined) n += 1;
                const at = Number(reg[key]?.updatedAt || 0);
                if (n > bestLen || (n === bestLen && best && at > best.at)) {
                    best = { key, at, source: 'libra' };
                    bestLen = n;
                }
            }
            for (const key of Object.keys(arayaReg)) {
                if (key === store.chatKey) continue;
                const known = (await readJson(st, arayaManifestKey(key)))?.recordToChunk;
                if (!known) continue;
                let n = 0;
                while (n < ids.length && known[ids[n]] !== undefined) n += 1;
                const at = Number(arayaReg[key]?.updatedAt || 0);
                if (n > bestLen || (n === bestLen && best && at > best.at)) {
                    best = { key, at, source: 'araya' };
                    bestLen = n;
                }
            }
            if (!best) return 0;
            const src = best.source === 'araya'
                ? await readArayaChatStore(best.key)
                : await loadChatStore(best.key);
            if (!src) return 0;
            const sm = src.manifest || {};
            const cl = o => JSON.parse(JSON.stringify(o));
            const copy = (id) => {
                const r = src.recordsById.get(id);
                if (!r) return false;
                const v = src.vectorsById.get(id);
                store.recordsById.set(id, cl(r));
                if (v) store.vectorsById.set(id, cl(v));
                markRecordDirty(store, id, Boolean(v));
                return true;
            };
            m.inheritedIds = [...new Set([...m.inheritedIds, ...(sm.inheritedIds || []).filter(copy)])];
            const prefix = new Set(ids.slice(0, bestLen).filter(copy));
            for (const ep of src.episodesById.values()) {
                if (ep.origin !== 'inherited' && !(ep.turnIds?.length && ep.turnIds.every(id => prefix.has(id)))) continue;
                store.episodesById.set(ep.id, cl(ep));
                store.episodesDirty = true;
                const v = src.episodeVectorsById.get(ep.id);
                if (v) {
                    store.episodeVectorsById.set(ep.id, cl(v));
                    store.epVecDirty = true;
                }
            }
            m.nextEpisodeSeq = Math.max(m.nextEpisodeSeq || 1, sm.nextEpisodeSeq || 1);
            if (!m.storyClockSeed && (sm.storyClockSeed || sm.storyClock)) {
                m.storyClockSeed = cl(sm.storyClockSeed || sm.storyClock);
            }
            if (Array.isArray(sm.chatRegex) && sm.chatRegex.length && !m.chatRegex?.length) {
                m.chatRegex = cl(sm.chatRegex);
            }
            if (Array.isArray(sm.regexOff) && sm.regexOff.length && !m.regexOff?.length) {
                m.regexOff = [...sm.regexOff];
            }
            if (src.chatCfg && !m.arayaChatCfg) {
                m.arayaChatCfg = cl(src.chatCfg);
            }
            if (Array.isArray(sm.orchestratedTurnIds) && sm.orchestratedTurnIds.length) {
                m.orchestratedTurnIds = [...new Set([...(m.orchestratedTurnIds || []), ...sm.orchestratedTurnIds.filter(id => prefix.has(id))])];
            } else if (best.source === 'araya') {
                const validCopied = [...prefix].filter(id => hasValidPacket(store.recordsById.get(id)?.packet));
                m.orchestratedTurnIds = [...new Set([...(m.orchestratedTurnIds || []), ...validCopied])].slice(-600);
            }
            m.branchedFrom = { chatKey: best.key, source: best.source, turns: prefix.size, at: Date.now() };
            return prefix.size;
        };

        const migrateLegacyLoreMemoriesOnce = (store, lorebook = []) => {
            const m = store.manifest;
            if (m.legacyLoreMigrated === true) return 0;
            const legacyEntries = (Array.isArray(lorebook) ? LibraLoreConsolidator.unpack(lorebook) : [])
                .filter(e => e?.comment === 'lmai_memory' && String(e?.content || '').trim());
            m.legacyLoreMigrated = true;
            store.manifestDirty = true;
            if (!legacyEntries.length) return 0;
            let imported = 0;
            const now = Date.now();
            for (let i = 0; i < legacyEntries.length; i += 1) {
                const entry = legacyEntries[i];
                const meta = MemoryEngine.parseMeta(entry.content) || {};
                const body = String(entry.content || '').replace(MemoryEngine.META_PATTERN, '').trim();
                if (!body) continue;
                const id = `legacy_${fnv1a64(`${entry.key || ''}:${meta.t || i}:${body.slice(0, 120)}`)}`;
                if (store.recordsById.has(id)) continue;
                const pkt = emptyPacket('legacy_migrated');
                pkt.s = body.slice(0, 320);
                pkt.time = meta.time || '';
                pkt.loc = meta.loc || '';
                pkt.cast = Array.isArray(meta.entities) ? meta.entities : [];
                if (body.length > 0) pkt.axes.N.push({ key: `Legacy.T${meta.t || (i + 1)}`, text: body.slice(0, 260) });
                const rec = {
                    id,
                    turnIdx: Math.max(1, Number(meta.t || (i + 1))),
                    msgChatIds: Array.isArray(meta.sourceMessageIds) ? meta.sourceMessageIds.slice() : [],
                    origin: 'inherited',
                    favorite: Number(meta.imp || 0) >= 8,
                    rawU: '',
                    rawA: body,
                    cleanU: '',
                    cleanA: body,
                    contentHash: fnv1a64(body),
                    packet: pkt,
                    createdAt: Number(meta.ts || now),
                    updatedAt: now
                };
                store.recordsById.set(id, rec);
                if (!m.inheritedIds.includes(id)) m.inheritedIds.push(id);
                markRecordDirty(store, id, false);
                imported += 1;
            }
            return imported;
        };

        const pruneDormantInStore = async (store, maxKeep = MAX_DORMANT_RECORDS) => {
            const m = store.manifest;
            const activeSet = new Set([...m.inheritedIds, ...m.activeChain]);
            const dormant = [...store.recordsById.values()].filter(r => !activeSet.has(r.id));
            if (dormant.length <= maxKeep) return 0;
            dormant.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            const toDrop = dormant.slice(maxKeep);
            for (const rec of toDrop) {
                const cid = m.recordToChunk[rec.id];
                if (cid !== undefined) {
                    store.dirtyChunks.add(cid);
                    if (store.vectorsById.has(rec.id)) store.dirtyVecChunks.add(cid);
                }
                delete m.recordToChunk[rec.id];
                store.recordsById.delete(rec.id);
                store.vectorsById.delete(rec.id);
            }
            for (const [eid, ep] of [...store.episodesById.entries()]) {
                if (ep.origin !== 'inherited' && !(ep.turnIds || []).every(id => activeSet.has(id))) {
                    store.episodesById.delete(eid);
                    if (store.episodeVectorsById.delete(eid)) store.epVecDirty = true;
                    store.episodesDirty = true;
                }
            }
            m.dormantCount = maxKeep;
            m.orchestratedTurnIds = (m.orchestratedTurnIds || []).filter(id => activeSet.has(id));
            store.manifestDirty = true;
            await saveChatStore(store);
            return toDrop.length;
        };

        const getActiveRecords = (store) => {
            if (!store) return [];
            const out = [];
            for (const id of [...(store.manifest.inheritedIds || []), ...(store.manifest.activeChain || [])]) {
                const r = store.recordsById.get(id);
                if (r) out.push(r);
            }
            return out;
        };

        const getActiveEpisodes = (store) => {
            if (!store) return [];
            const activeSet = new Set(store.manifest.activeChain || []);
            const out = [];
            for (const ep of store.episodesById.values()) {
                if (ep.origin === 'inherited' || (ep.turnIds?.length > 0 && ep.turnIds.every(id => activeSet.has(id)))) {
                    out.push(ep);
                }
            }
            return out.sort((a, b) => (Number(a.seq || 0) - Number(b.seq || 0)) || (Number(a.startTurnIdx || 0) - Number(b.startTurnIdx || 0)));
        };

        const nativeMsgIdsOf = (ids = []) => (Array.isArray(ids) ? ids.map(String).filter(id => id && !id.startsWith('__idx_')) : []);
        const sameNativeMsgIds = (aIds = [], bIds = []) => {
            const a = nativeMsgIdsOf(aIds);
            const b = nativeMsgIdsOf(bIds);
            if (!a.length || !b.length) return true;
            if (a.length !== b.length) return false;
            return a.every((id, i) => id === b[i]);
        };
        const sameTurnUnderCurrentFilter = (stored, current, rulesOrTags = null) => {
            if (!stored || !current || stored.origin === 'inherited') return false;
            if (!sameNativeMsgIds(stored.msgChatIds, current.msgChatIds)) return false;
            const storedRawHash = stored.rawHash || ((stored.rawU || stored.rawA) ? fnv1a64(`${stored.rawU || ''}\u0000${stored.rawA || ''}`) : '');
            const currentRawHash = current.rawHash || fnv1a64(`${current.rawU || ''}\u0000${current.rawA || ''}`);
            if (storedRawHash && currentRawHash && storedRawHash === currentRawHash) return true;
            const effectiveRules = resolveEffectiveSourceRules(rulesOrTags ?? { sourceRules: CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: CORE_CONFIG.memory.sourceIgnoreTags });
            const projU = cleanSourceText(stored.rawU !== undefined ? stored.rawU : stored.cleanU, effectiveRules);
            const projA = cleanSourceText(stored.rawA !== undefined ? stored.rawA : stored.cleanA, effectiveRules);
            const curU = current.cleanU !== undefined ? current.cleanU : cleanSourceText(current.rawU, effectiveRules);
            const curA = current.cleanA !== undefined ? current.cleanA : cleanSourceText(current.rawA, effectiveRules);
            return projU === curU && projA === curA;
        };

        const syncLiveChat = async (store, chat, label = '', options = {}) => {
            if (!store) return { store: null, liveTurns: [] };
            if (options?.lore) migrateLegacyLoreMemoriesOnce(store, options.lore);
            const rulesInput = (options?.ignoreTags !== undefined || options?.sourceRules !== undefined)
                ? { sourceRules: options.sourceRules ?? CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: options.ignoreTags ?? CORE_CONFIG.memory.sourceIgnoreTags }
                : { sourceRules: CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: CORE_CONFIG.memory.sourceIgnoreTags };
            const effectiveRules = resolveEffectiveSourceRules(rulesInput);
            let liveTurns = [];
            if (chat) {
                const msgs = Array.isArray(chat?.message) ? chat.message : [];
                const scope = options?.scope || { chatKey: store.chatKey, chat, char: options?.char || null };
                const { activeEntries } = await collectRegexEntries(scope, store, CORE_CONFIG);
                const needsCbsOrRegex = activeEntries.length > 0 || msgs.some(x => extractMessageText(x).includes('{{'));
                if (needsCbsOrRegex && msgs.length) {
                    const rawItems = msgs.map((x, idx) => ({ index: idx, role: extractMessageRole(x), text: extractMessageText(x) }));
                    const prepped = await prepareMessagesWithCbsRegex(scope, store, CORE_CONFIG, rawItems, effectiveRules);
                    const cleanByIdx = new Map(prepped.map(p => [p.index, p.clean]));
                    liveTurns = extractLiveTurns(chat, effectiveRules, (raw, idx) => cleanByIdx.get(idx) ?? cleanSourceText(raw, effectiveRules));
                } else {
                    liveTurns = extractLiveTurns(chat, effectiveRules);
                }
            }
            const m = store.manifest;
            if (m.branchProbe === 'pending' && liveTurns.length) {
                await inheritBranchMemory(store, liveTurns).catch(() => 0);
            }
            const byTurnIdx = new Map();
            for (const rec of store.recordsById.values()) {
                if (rec.origin === 'inherited') continue;
                if (!byTurnIdx.has(rec.turnIdx)) byTurnIdx.set(rec.turnIdx, []);
                byTurnIdx.get(rec.turnIdx).push(rec);
            }
            const prevChain = Array.isArray(m.activeChain) ? m.activeChain.slice() : [];
            const newChain = [];
            const now = Date.now();
            for (const t of liveTurns) {
                let rec = store.recordsById.get(t.chainHash);
                if (rec && (rec.origin === 'inherited' || !sameNativeMsgIds(rec.msgChatIds, t.msgChatIds))) {
                    rec = null;
                }
                if (!rec) {
                    let matched = (byTurnIdx.get(t.turnIdx) || []).find(c => sameTurnUnderCurrentFilter(c, t, effectiveRules));
                    if (!matched) {
                        for (const c of store.recordsById.values()) {
                            if (c.origin !== 'inherited' && c.turnIdx === t.turnIdx && sameTurnUnderCurrentFilter(c, t, effectiveRules)) {
                                matched = c;
                                break;
                            }
                        }
                    }
                    if (matched) {
                        // Source tag filter principle: keep the existing record ID, packet, vector and episodes intact.
                        rec = matched;
                    }
                }
                if (!rec) {
                    const em = analyzeEmotionLite(`${t.cleanU}\n${t.cleanA}`);
                    rec = {
                        id: t.chainHash,
                        turnIdx: t.turnIdx,
                        msgChatIds: t.msgChatIds,
                        origin: 'live',
                        favorite: false,
                        rawU: t.rawU,
                        rawA: t.rawA,
                        rawHash: t.rawHash,
                        cleanU: t.cleanU,
                        cleanA: t.cleanA,
                        contentHash: t.contentHash,
                        packet: hasValidPacket(t.inlinePacket) ? t.inlinePacket : emptyPacket('none'),
                        emo: Number(em.intensity.toFixed(2)),
                        emoDom: em.dominant === 'neutral' ? '' : em.dominant,
                        createdAt: now,
                        updatedAt: now
                    };
                    store.recordsById.set(rec.id, rec);
                    markRecordDirty(store, rec.id, false);
                } else {
                    let chg = false;
                    if (!rec.locked && hasValidPacket(t.inlinePacket) && (rec.packet?.source === 'none' || !hasValidPacket(rec.packet) || (rec.packet?.partial && !t.inlinePacket.partial))) {
                        rec.packet = t.inlinePacket;
                        chg = true;
                    }
                    if (rec.turnIdx !== t.turnIdx) {
                        rec.turnIdx = t.turnIdx;
                        chg = true;
                    }
                    if (rec.rawU !== t.rawU || rec.rawA !== t.rawA || rec.rawHash !== t.rawHash) {
                        rec.rawU = t.rawU;
                        rec.rawA = t.rawA;
                        rec.rawHash = t.rawHash;
                        chg = true;
                    }
                    if (rec.cleanU !== t.cleanU || rec.cleanA !== t.cleanA || rec.contentHash !== t.contentHash) {
                        rec.cleanU = t.cleanU;
                        rec.cleanA = t.cleanA;
                        rec.contentHash = t.contentHash;
                        const em = analyzeEmotionLite(`${rec.cleanU}\n${rec.cleanA}`);
                        rec.emo = Number(em.intensity.toFixed(2));
                        rec.emoDom = em.dominant === 'neutral' ? '' : em.dominant;
                        chg = true;
                    }
                    if (JSON.stringify(rec.msgChatIds || []) !== JSON.stringify(t.msgChatIds)) {
                        rec.msgChatIds = t.msgChatIds;
                        chg = true;
                    }
                    if (chg) {
                        rec.updatedAt = now;
                        markRecordDirty(store, rec.id, false);
                    }
                }
                newChain.push(rec.id);
            }
            if (m.activeChain.length !== newChain.length || m.activeChain.some((id, i) => id !== newChain[i])) {
                m.activeChain = newChain;
                store.manifestDirty = true;
            }
            const newSet = new Set(newChain);
            const reverted = prevChain.length > 0 && (newChain.length < prevChain.length || prevChain.some((id, i) => newChain[i] !== id));
            const revertedIds = reverted ? prevChain.filter(id => !newSet.has(id)) : [];
            const activeSet = new Set([...m.inheritedIds, ...newChain]);
            const dormantCount = [...store.recordsById.keys()].filter(id => !activeSet.has(id)).length;
            if (m.dormantCount !== dormantCount) {
                m.dormantCount = dormantCount;
                store.manifestDirty = true;
            }
            const orderedActive = getActiveRecords(store);
            m.storyClock = computeStoryTimeline(orderedActive, CORE_CONFIG.memory.storyAnchorDate, m.storyClockSeed, CORE_CONFIG.memory.storyCalendar);
            for (const ep of getActiveEpisodes(store)) {
                if (ep.origin !== 'inherited' && Array.isArray(ep.turnIds)) {
                    const tr = computeEpisodeTimeRange(ep.turnIds.map(id => store.recordsById.get(id)).filter(Boolean));
                    if (tr && tr !== ep.timeRange) {
                        ep.timeRange = tr;
                        store.episodesDirty = true;
                    }
                }
            }
            let head = null;
            for (let i = orderedActive.length - 1; i >= 0; i -= 1) {
                const r = orderedActive[i];
                if (!r.muted && hasValidPacket(r.packet)) {
                    head = { id: r.id, turnIdx: r.turnIdx, s: r.packet.s, loc: r.packet.loc, time: r.computedTime?.display || r.packet.time, cast: r.packet.cast };
                    break;
                }
            }
            m.lastSceneHead = head;
            const nextAliases = buildEntityAliasIndex(orderedActive, getActiveEpisodes(store), m.charName ? [m.charName] : []).toPlainObject();
            if (JSON.stringify(m.aliases || {}) !== JSON.stringify(nextAliases)) {
                m.aliases = nextAliases;
                store.manifestDirty = true;
            }
            reduceContinuityState(store, { scopeId: store.rawScopeId || label || store.chatKey });
            await saveChatStore(store, label);
            if (dormantCount > MAX_DORMANT_RECORDS) await pruneDormantInStore(store, MAX_DORMANT_RECORDS);
            return { store, liveTurns, reverted, revertedIds, prevChainLength: prevChain.length, nextChainLength: newChain.length };
        };

        // ── LLM / Inline Archivist Prompt Builders ──
        const packetSpecLines = (mode) => {
            const inl = mode === 'inline';
            const ep = mode === 'ep';
            if (ep) {
                return [
                    'S: <3-5 sentence episode arc summary>',
                    'LOC: <main locations> | TIME: <time range> | CAST: <key cast>',
                    'E: <Key character shifts or relationship milestones>',
                    'W: <Persistent world/setting shifts>',
                    'N: <Major plot events completed>',
                    'P: <Unresolved hooks carried forward>',
                    'RESOLVED: <hook keys resolved in this episode>'
                ];
            }
            return [
                'S: <1-2 sentence grounded summary>',
                `LOC: <scene location> | TIME: <in-story timestamp or shift${inl ? ' e.g. 밤, 14:30, 다음날 아침, 유지' : ''}> | CAST: <comma-separated present characters>`,
                'CAL: <(optional; ONLY for non-Gregorian/custom calendar) name | 월:spec | 요일:list>',
                `E: <Character.Aspect | state, emotion, or relationship fact${inl ? ' (0-3 lines)' : ''}>`,
                `W: <World/Location | rule, environment, or faction change${inl ? ' (0-2 lines)' : ''}>`,
                `N: <Narrative/Event | completed action or reveal in past tense${inl ? ' (0-2 lines)' : ''}>`,
                `P: <OpenHook | durable unresolved goal, promise, or deadline${inl ? ' (0-2 lines)' : ''}>`,
                'RESOLVED: <comma-separated resolved P hook keys if any>'
            ];
        };

        const buildInlinePacketGuide = (cfg = CORE_CONFIG.memory, openHooks = []) => {
            const mem = cfg?.memory && typeof cfg.memory === 'object' ? cfg.memory : (cfg || CORE_CONFIG.memory);
            const lines = [
                '[LIBRA_PACKET_GUIDE]',
                `At the very end of your response, append a hidden memory packet in this exact flat format (${langInstruction(mem.packetLang)}):`,
                '<!-- LIBRA_PKT',
                ...packetSpecLines('inline')
            ];
            if (openHooks?.length) {
                lines.push(`Open P keys (copy into RESOLVED if completed/cancelled): ${openHooks.slice(0, 8).map(h => h.key).join(', ')}`);
            }
            lines.push('-->', '[/LIBRA_PACKET_GUIDE]');
            return lines.join('\n');
        };

        const reconcileFooterContractMessages = (messages = [], cfg = CORE_CONFIG.memory) => {
            if (cfg?.postReconcileFooter === false || !Array.isArray(messages) || !messages.length) {
                return Array.isArray(messages) ? messages : [];
            }
            const hasLeave = messages.some(m => typeof m?.content === 'string'
                && /(?:\[LEAVE FINAL EXECUTION CHECK\b|<statusdata>)/i.test(m.content)
                && /(?:STEP 3\s*—\s*CHARACTER-CARD STATUS LINE|LEAVE HUD)/i.test(m.content));
            const hasPacketGuide = messages.some(m => typeof m?.content === 'string'
                && /(?:HAYAKU|ARAYA_PKT|LIBRA_PKT|\[ARAYA_PACKET_GUIDE\]|\[LIBRA_PACKET_GUIDE\])/i.test(m.content));
            if (!hasLeave || !hasPacketGuide) return messages;
            const rep = 'Place the entire side-write memory packet at the very bottom AFTER </statusdata> and any character-card status line.';
            const endRep = 'FINAL CONTENT MUST END WITH THE MEMORY PACKET AFTER </statusdata> AND ANY STATUS LINE';
            return messages.map((m) => {
                if (!m || m.role !== 'system' || m.cache_control || typeof m.content !== 'string'
                    || !/<\/?statusdata>/i.test(m.content)) {
                    return m;
                }
                const s1 = m.content
                    .replace(/IMMEDIATELY BEFORE <\/statusdata>\.\s*FINAL CONTENT MUST END WITH:\s*<\/statusdata>/gi, rep)
                    .replace(/(?:place|emit|output|put|append)\b[^.\n]*?\binside\s*<statusdata>[^.\n]*?<\/statusdata>/gi, rep);
                const next = s1 === m.content
                    ? m.content.replace(/FINAL CONTENT MUST END WITH:\s*<\/statusdata>/gi, endRep)
                    : s1;
                return next === m.content ? m : { ...m, content: next };
            });
        };

        const buildLlmPacketMessages = (rec, prevAnchor, openHooks = [], cfg = CORE_CONFIG) => {
            const mem = cfg?.memory && typeof cfg.memory === 'object' ? cfg.memory : CORE_CONFIG.memory;
            const sys = [
                'You are a narrative memory archivist condensing ONE roleplay turn into a flat structured packet.',
                `Extract ONLY facts directly grounded in the provided turn. ${langInstruction(mem.packetLang)}`,
                'Output ONLY the 4-axis packet lines without prose preambles or markdown.',
                'Format:',
                ...packetSpecLines('llm'),
                'Use exact character proper names. Omit empty axes except S and LOC.'
            ].join('\n');
            const user = [
                prevAnchor ? `[PREVIOUS SCENE ANCHOR]\n${prevAnchor}` : '',
                openHooks.length ? `[OPEN P HOOKS]\n${openHooks.slice(0, 8).map(h => `- ${h.key}: ${h.text}`).join('\n')}` : '',
                `[USER INPUT]\n${String(rec.cleanU || '').slice(0, 1800)}`,
                `[ASSISTANT RESPONSE]\n${String(rec.cleanA || '').slice(0, 3200)}`
            ].filter(Boolean).join('\n\n');
            return { sys, user };
        };

        const buildEpisodeResumMessages = (turnRecs = [], prevEps = [], cfg = CORE_CONFIG) => {
            const mem = cfg?.memory && typeof cfg.memory === 'object' ? cfg.memory : CORE_CONFIG.memory;
            const useRaw = mem.resumInputMode === 'raw';
            const sys = [
                'You are a macro narrative archivist consolidating multiple consecutive roleplay turns into ONE concise episode memory packet.',
                `Merge routine actions into overarching plot arcs. ${langInstruction(mem.packetLang)}`,
                'Format:',
                ...packetSpecLines('ep')
            ].join('\n');
            const log = turnRecs.map((r) => {
                if (!useRaw && hasValidPacket(r.packet)) {
                    return `[T${r.turnIdx}]\n${formatFlatPacket(r.packet)}`;
                }
                const snip = `${r.cleanU ? `U: ${String(r.cleanU).slice(0, 180)}` : ''} / ${r.cleanA ? `A: ${String(r.cleanA).slice(0, 270)}` : ''}`.trim();
                return `[T${r.turnIdx}]\nS: ${snip}`;
            }).join('\n---\n');
            const user = [
                prevEps.length ? `[PREVIOUS ARCS]\n${prevEps.slice(-2).map(e => `EP${e.seq} (${e.timeRange || ''}): ${e.packet?.s || ''}`).join('\n')}` : '',
                `[TURN SPAN: T${turnRecs[0]?.turnIdx || 0}~T${turnRecs[turnRecs.length - 1]?.turnIdx || 0}]`,
                `[EPISODE LOG]\n${log}`
            ].filter(Boolean).join('\n\n');
            return { sys, user };
        };

        const resolveSyncLlmProfile = (cfg = MemoryEngine.CONFIG) => {
            if (cfg?.auxLlm?.enabled && isLLMProfileConfigured(cfg, 'aux')) return 'aux';
            if (isLLMProfileConfigured(cfg, 'primary')) return 'primary';
            return '';
        };

        const analyzeTurnWithLlm = async (scope, store, rec, prevRec, cfg = MemoryEngine.CONFIG) => {
            if (!rec || rec.locked) return rec;
            const profile = resolveSyncLlmProfile(cfg);
            if (!profile) {
                return rec;
            }
            let anchor = '';
            if (prevRec && hasValidPacket(prevRec.packet)) {
                anchor = `LOC: ${prevRec.packet.loc || '-'} | TIME: ${prevRec.computedTime?.display || prevRec.packet.time || '-'}\nS: ${prevRec.packet.s || ''}`;
            }
            const curActive = getActiveRecords(store);
            const idx = curActive.indexOf(rec);
            const priorActive = idx > 0 ? curActive.slice(0, idx) : [];
            const openHooks = priorActive.length ? buildMemoryLifecycle(priorActive, getActiveEpisodes(store), { pruneStaleHooks: cfg?.memory?.postPruneStaleHooks !== false }).openHooks : [];
            const { sys, user } = buildLlmPacketMessages(rec, anchor, openHooks, cfg);
            const out = await LLMProvider.call(cfg, sys, user, {
                profile,
                forceNonStreaming: true,
                maxTokens: 700,
                domain: 'db_sync',
                governorApproved: true,
                reason: 'db-sync-l0',
                label: 'DB-Sync L0'
            });
            if (out?.skipped) return rec;
            const parsed = parseFlatPacket(out?.content || '', { source: 'llm', allowBare: true });
            if (!hasValidPacket(parsed)) {
                throw new Error('4-axis packet parse failed');
            }
            rec.packet = parsed;
            rec.updatedAt = Date.now();
            markRecordDirty(store, rec.id, false);
            mClockRefresh(store);
            return rec;
        };

        const mClockRefresh = (store) => {
            if (!store) return;
            const ordered = getActiveRecords(store);
            store.manifest.storyClock = computeStoryTimeline(ordered, CORE_CONFIG.memory.storyAnchorDate, store.manifest.storyClockSeed, CORE_CONFIG.memory.storyCalendar);
            store.manifest.aliases = buildEntityAliasIndex(ordered, getActiveEpisodes(store), store.manifest.charName ? [store.manifest.charName] : []).toPlainObject();
        };

        const generateEpisodeForTurns = async (store, batch = [], prevEps = [], cfg = MemoryEngine.CONFIG, scopeLabel = '') => {
            if (!batch.length) return null;
            const profile = resolveSyncLlmProfile(cfg);
            if (!profile) return null;
            const { sys, user } = buildEpisodeResumMessages(batch, prevEps, cfg);
            const out = await LLMProvider.call(cfg, sys, user, {
                profile,
                forceNonStreaming: true,
                maxTokens: 900,
                domain: 'db_sync',
                governorApproved: true,
                reason: 'db-sync-l1',
                label: 'DB-Sync L1'
            });
            if (out?.skipped) return null;
            const parsed = parseFlatPacket(out?.content || '', { source: 'llm', allowBare: true });
            if (!hasValidPacket(parsed)) throw new Error('Episode packet parse failed');
            const turnIds = batch.map(r => r.id);
            const seq = Number(store.manifest.nextEpisodeSeq || 1);
            store.manifest.nextEpisodeSeq = seq + 1;
            store.manifestDirty = true;
            const ep = {
                id: `ep_${fnv1a64(turnIds.join(','))}`,
                seq,
                origin: 'live',
                turnIds,
                startTurnIdx: batch[0].turnIdx,
                endTurnIdx: batch[batch.length - 1].turnIdx,
                timeRange: computeEpisodeTimeRange(batch),
                favorite: false,
                packet: parsed,
                updatedAt: Date.now()
            };
            store.episodesById.set(ep.id, ep);
            store.episodesDirty = true;
            await saveChatStore(store, scopeLabel);
            return ep;
        };

        const embedRecords = async (store, records = [], cfg = MemoryEngine.CONFIG) => {
            const prof = embeddingProfileKey(cfg);
            if (!prof || !records.length) return 0;
            let count = 0;
            for (const rec of records) {
                const txt = `${formatFlatPacket(rec.packet)}\n${(rec.cleanU || '').slice(0, 400)}\n${(rec.cleanA || '').slice(0, 600)}`.trim().slice(0, 1800);
                if (!txt) continue;
                const vec = await MemoryEngine.EmbeddingEngine.getEmbedding(txt);
                if (Array.isArray(vec) && vec.length) {
                    const q = quantizeVector(vec);
                    store.vectorsById.set(rec.id, { profileKey: prof, ...q });
                    markRecordDirty(store, rec.id, true);
                    count += 1;
                }
            }
            return count;
        };

        // ── Unified Continuity State Engine v2 (Overwrite-Only Materialized View + Claim Isolation) ──
        const CONTINUITY_STATE_SCHEMA = 'libra.continuity_state.v2';
        const CONTINUITY_FORBIDDEN_KEYS = new Set([
            'history', 'histories', 'events_log', 'revisions', 'previous',
            'inner_thoughts', 'hidden_motive', 'affinity_score', 'nextsceneplan',
            '__proto__', 'prototype', 'constructor'
        ]);
        const CONTINUITY_REL_DIMENSIONS = new Set([
            'trust', 'affection', 'attraction', 'fear', 'obligation', 'hostility',
            'distance', 'cooperation', 'authority', 'dependency', 'knowledge', 'other'
        ]);
        const normalizeStateText = (val = '') => String(val ?? '').replace(/\s+/g, ' ').trim();
        const stateSemanticEqual = (a, b) => {
            if (a === b) return true;
            if (a == null || b == null) return a == null && b == null;
            if (typeof a === 'string' && typeof b === 'string') {
                return normalizeStateText(a).toLowerCase() === normalizeStateText(b).toLowerCase();
            }
            if (typeof a !== typeof b) return false;
            if (Array.isArray(a) || Array.isArray(b)) {
                if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
                return a.every((item, idx) => stateSemanticEqual(item, b[idx]));
            }
            if (typeof a === 'object') {
                const keysA = Object.keys(a).filter(k => !CONTINUITY_FORBIDDEN_KEYS.has(k.toLowerCase())).sort();
                const keysB = Object.keys(b).filter(k => !CONTINUITY_FORBIDDEN_KEYS.has(k.toLowerCase())).sort();
                if (keysA.length !== keysB.length) return false;
                return keysA.every((k, i) => k === keysB[i] && stateSemanticEqual(a[k], b[k]));
            }
            return false;
        };
        const canonicalEntitySlug = (name = '') => normalizeStateText(name).toLowerCase();
        const makeDeterministicStateId = (prefix, ...parts) => `${prefix}_${fnv1a64(parts.map(p => canonicalEntitySlug(p)).join('|')).slice(0, 12)}`;
        const makeCharEntityId = (name) => makeDeterministicStateId('ce_char', name);
        const makeWorldEntityId = (name) => makeDeterministicStateId('ce_world', name);
        const makeRelEntityId = (subjectId, targetId, dimension = 'other') => {
            const dim = CONTINUITY_REL_DIMENSIONS.has(String(dimension || '').toLowerCase())
                ? String(dimension).toLowerCase()
                : 'other';
            return makeDeterministicStateId('cs_rel', subjectId, targetId, dim);
        };
        const computeStateBasisFingerprint = (store) => {
            const active = getActiveRecords(store);
            const eps = getActiveEpisodes(store);
            const sig = [
                active.map(r => `${r.id}:${r.turnIdx}:${hasValidPacket(r.packet) ? fnv1a64(formatFlatPacket(r.packet)) : 'none'}`).join(','),
                eps.map(e => `${e.id}:${e.seq}:${e.updatedAt || 0}`).join(',')
            ].join('|');
            return fnv1a64(sig);
        };
        const createEmptyContinuityState = (store, scopeId = '') => ({
            schema: CONTINUITY_STATE_SCHEMA,
            scopeKey: String(scopeId || store?.rawScopeId || store?.chatKey || ''),
            worldlineId: 'main',
            status: 'empty',
            reviewedThroughTurn: 0,
            changedThroughTurn: 0,
            basisFingerprint: computeStateBasisFingerprint(store),
            characters: [],
            relationships: [],
            world: [],
            narrative: {
                activeArcs: [],
                openThreads: [],
                resolvedThreads: [],
                continuityLocks: [],
                recentEvents: [],
                sceneTime: ''
            },
            pendingClaims: [],
            updatedAt: Date.now()
        });
        const sanitizeStateFields = (obj = {}) => {
            if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
            const out = {};
            for (const [k, v] of Object.entries(obj)) {
                const low = String(k || '').trim().toLowerCase();
                if (!low || CONTINUITY_FORBIDDEN_KEYS.has(low)) continue;
                out[String(k).trim()] = v;
            }
            return out;
        };
        const setEntityStateFieldWithProvenance = (row, fieldName, rawVal, evidence, options = {}) => {
            const field = normalizeStateText(fieldName).slice(0, 64);
            const low = field.toLowerCase();
            if (!field || CONTINUITY_FORBIDDEN_KEYS.has(low)) return false;
            row.state = sanitizeStateFields(row.state);
            row.fieldEvidence = row.fieldEvidence && typeof row.fieldEvidence === 'object' ? row.fieldEvidence : {};
            row.clearedFieldEvidence = row.clearedFieldEvidence && typeof row.clearedFieldEvidence === 'object' ? row.clearedFieldEvidence : {};
            const effect = String(options?.effect || '').toLowerCase();
            if (effect === 'clear' || low === 'clear') {
                const clearTarget = effect === 'clear' ? field : normalizeStateText(rawVal);
                if (!clearTarget || CONTINUITY_FORBIDDEN_KEYS.has(clearTarget.toLowerCase())) return false;
                const hadValue = Object.prototype.hasOwnProperty.call(row.state, clearTarget);
                if (!hadValue) return false;
                delete row.state[clearTarget];
                delete row.fieldEvidence[clearTarget];
                row.clearedFieldEvidence[clearTarget] = { ...evidence, effect: 'clear' };
                return true;
            }
            const nextVal = typeof rawVal === 'string' ? normalizeStateText(rawVal).slice(0, 1200) : rawVal;
            if (nextVal === undefined || nextVal === null || nextVal === '') return false;
            const prevRow = options?.prevRow;
            const existingVal = Object.prototype.hasOwnProperty.call(row.state, field) ? row.state[field] : undefined;
            if (existingVal !== undefined && stateSemanticEqual(existingVal, nextVal)) {
                return false; // No-op suppression: preserve original evidence & changedThroughTurn
            }
            if (prevRow?.state && Object.prototype.hasOwnProperty.call(prevRow.state, field) && stateSemanticEqual(prevRow.state[field], nextVal) && prevRow.fieldEvidence?.[field]) {
                row.state[field] = nextVal;
                row.fieldEvidence[field] = safeClone(prevRow.fieldEvidence[field]);
                return false;
            }
            row.state[field] = nextVal;
            row.fieldEvidence[field] = evidence;
            delete row.clearedFieldEvidence[field];
            return true;
        };
        const resolveAlias = (aliasIndex, name = '') => {
            const clean = normalizeStateText(name);
            if (!clean) return '';
            if (typeof aliasIndex?.canonOf === 'function') return normalizeStateText(aliasIndex.canonOf(clean)) || clean;
            if (typeof aliasIndex?.resolve === 'function') return normalizeStateText(aliasIndex.resolve(clean)) || clean;
            return clean;
        };
        const upsertStateEntityRow = (list, id, name, aliasIndex) => {
            const cleanName = normalizeStateText(name).slice(0, 120);
            const resolvedName = resolveAlias(aliasIndex, cleanName);
            const targetId = id || makeCharEntityId(resolvedName);
            let row = list.find(r => r.id === targetId || canonicalEntitySlug(r.name) === canonicalEntitySlug(resolvedName));
            if (!row) {
                row = {
                    id: targetId,
                    name: resolvedName,
                    aliases: [],
                    state: {},
                    fieldEvidence: {},
                    clearedFieldEvidence: {}
                };
                list.push(row);
            } else if (cleanName && canonicalEntitySlug(cleanName) !== canonicalEntitySlug(row.name) && !row.aliases.includes(cleanName)) {
                row.aliases.push(cleanName);
            }
            return row;
        };
        const parseRelClaim = (keyStr = '', valStr = '') => {
            const relMatch = String(keyStr || '').match(/^([^->\n(]+?)\s*->\s*([^(\n]+?)(?:\(([^)]+)\))?$/);
            if (!relMatch) return null;
            const subject = normalizeStateText(relMatch[1]);
            const target = normalizeStateText(relMatch[2]);
            const rawDim = normalizeStateText(relMatch[3] || 'other').toLowerCase();
            const dimension = CONTINUITY_REL_DIMENSIONS.has(rawDim) ? rawDim : 'other';
            if (!subject || !target) return null;
            return { subject, target, dimension, value: normalizeStateText(valStr) };
        };
        const applySingleClaimToContinuityState = (targetState, claim, turnIdx, turnId, aliasIndex, prevBaseline = null) => {
            const axis = String(claim?.axis || '').toUpperCase();
            const rawItem = claim?.item;
            if (rawItem && (rawItem.invalid === true || rawItem.__throw === true)) {
                throw new Error(String(rawItem.reason || 'malformed_claim'));
            }
            const k = normalizeStateText(typeof rawItem === 'string' ? rawItem : (rawItem?.k || rawItem?.key || ''));
            // parseFlatPacket emits {key, text}; {k, v} / {val} remain accepted for older stores and imports.
            const v = normalizeStateText(typeof rawItem === 'object' && rawItem ? (rawItem.text ?? rawItem.v ?? rawItem.val ?? '') : '');
            const evidence = { turnIdx, turnId, axis, source: claim?.source || 'packet' };
            let mutated = false;

            if (axis === 'E') {
                const rel = parseRelClaim(k, v);
                if (rel) {
                    const subjCanon = resolveAlias(aliasIndex, rel.subject);
                    const targCanon = resolveAlias(aliasIndex, rel.target);
                    const subjRow = upsertStateEntityRow(targetState.characters, makeCharEntityId(subjCanon), subjCanon, aliasIndex);
                    const targRow = upsertStateEntityRow(targetState.characters, makeCharEntityId(targCanon), targCanon, aliasIndex);
                    const relId = makeRelEntityId(subjRow.id, targRow.id, rel.dimension);
                    let relRow = targetState.relationships.find(r => r.id === relId);
                    if (!relRow) {
                        relRow = {
                            id: relId,
                            subjectId: subjRow.id,
                            targetId: targRow.id,
                            subjectName: subjRow.name,
                            targetName: targRow.name,
                            dimension: rel.dimension,
                            state: {},
                            fieldEvidence: {},
                            clearedFieldEvidence: {}
                        };
                        targetState.relationships.push(relRow);
                    }
                    const prevRel = prevBaseline?.relationships?.find(r => r.id === relId);
                    if (setEntityStateFieldWithProvenance(relRow, 'value', rel.value || 'active', evidence, { prevRow: prevRel, effect: rawItem?.effect })) {
                        mutated = true;
                    }
                    return mutated;
                }
                const dotIdx = k.indexOf('.');
                const entityName = dotIdx > 0 ? k.slice(0, dotIdx).trim() : (k || '');
                const aspect = dotIdx > 0 ? k.slice(dotIdx + 1).trim() : 'status';
                if (!entityName || CONTINUITY_FORBIDDEN_KEYS.has(aspect.toLowerCase())) {
                    if (CONTINUITY_FORBIDDEN_KEYS.has(aspect.toLowerCase())) {
                        throw new Error(`forbidden_state_key:${aspect}`);
                    }
                    return false;
                }
                const canonName = resolveAlias(aliasIndex, entityName);
                const charId = makeCharEntityId(canonName);
                const row = upsertStateEntityRow(targetState.characters, charId, canonName, aliasIndex);
                const prevChar = prevBaseline?.characters?.find(c => c.id === charId);
                if (setEntityStateFieldWithProvenance(row, aspect, v || k, evidence, { prevRow: prevChar, effect: rawItem?.effect })) {
                    mutated = true;
                }
                return mutated;
            }
            if (axis === 'W') {
                const dotIdx = k.indexOf('.');
                const worldName = dotIdx > 0 ? k.slice(0, dotIdx).trim() : (k || 'world');
                const aspect = dotIdx > 0 ? k.slice(dotIdx + 1).trim() : 'condition';
                if (CONTINUITY_FORBIDDEN_KEYS.has(aspect.toLowerCase())) {
                    throw new Error(`forbidden_state_key:${aspect}`);
                }
                const worldId = makeWorldEntityId(worldName);
                let wRow = targetState.world.find(w => w.id === worldId || canonicalEntitySlug(w.name) === canonicalEntitySlug(worldName));
                if (!wRow) {
                    wRow = { id: worldId, name: worldName, aliases: [], state: {}, fieldEvidence: {}, clearedFieldEvidence: {} };
                    targetState.world.push(wRow);
                }
                const prevWorld = prevBaseline?.world?.find(w => w.id === worldId);
                if (setEntityStateFieldWithProvenance(wRow, aspect, v || k, evidence, { prevRow: prevWorld, effect: rawItem?.effect })) {
                    mutated = true;
                }
                return mutated;
            }
            if (axis === 'N') {
                const summaryLine = v ? `${k}: ${v}` : k;
                if (summaryLine && !targetState.narrative.recentEvents.some(e => stateSemanticEqual(e, summaryLine))) {
                    targetState.narrative.recentEvents.push(summaryLine);
                    if (targetState.narrative.recentEvents.length > 20) {
                        targetState.narrative.recentEvents = targetState.narrative.recentEvents.slice(-20);
                    }
                    mutated = true;
                }
                return mutated;
            }
            if (axis === 'P') {
                if (!k) return false;
                const existingIdx = targetState.narrative.openThreads.findIndex(t => canonicalEntitySlug(t.key) === canonicalEntitySlug(k));
                const nextThread = { key: k, text: v || k, turnIdx, turnId };
                if (existingIdx >= 0) {
                    if (!stateSemanticEqual(targetState.narrative.openThreads[existingIdx].text, nextThread.text)) {
                        targetState.narrative.openThreads[existingIdx] = nextThread;
                        mutated = true;
                    }
                } else {
                    targetState.narrative.openThreads.push(nextThread);
                    targetState.narrative.resolvedThreads = targetState.narrative.resolvedThreads.filter(r => canonicalEntitySlug(r.key) !== canonicalEntitySlug(k));
                    mutated = true;
                }
                return mutated;
            }
            if (axis === 'RESOLVED') {
                const resolvedKey = canonicalEntitySlug(k || v);
                if (!resolvedKey) return false;
                const beforeLen = targetState.narrative.openThreads.length;
                targetState.narrative.openThreads = targetState.narrative.openThreads.filter(t => canonicalEntitySlug(t.key) !== resolvedKey);
                if (targetState.narrative.openThreads.length !== beforeLen) {
                    targetState.narrative.resolvedThreads.push({ key: k || v, turnIdx, turnId });
                    if (targetState.narrative.resolvedThreads.length > 24) {
                        targetState.narrative.resolvedThreads = targetState.narrative.resolvedThreads.slice(-24);
                    }
                    mutated = true;
                }
                return mutated;
            }
            return false;
        };
        const applyPacketToContinuityState = (targetState, sourceRecord, sourceTag, aliasIndex, prevBaseline = null, isolateClaims = false) => {
            const pkt = sourceRecord?.packet;
            if (!hasValidPacket(pkt)) return { mutated: false, quarantined: 0 };
            const turnIdx = Number(sourceRecord?.turnIdx ?? sourceRecord?.endTurnIdx ?? 0);
            const turnId = String(sourceRecord?.id || '');
            let mutated = false;
            let quarantined = 0;

            if (pkt.loc && Array.isArray(pkt.cast)) {
                for (const rawCast of pkt.cast) {
                    const canon = resolveAlias(aliasIndex, rawCast);
                    if (!canon) continue;
                    const cId = makeCharEntityId(canon);
                    const cRow = upsertStateEntityRow(targetState.characters, cId, canon, aliasIndex);
                    const prevC = prevBaseline?.characters?.find(c => c.id === cId);
                    if (setEntityStateFieldWithProvenance(cRow, 'location', pkt.loc, { turnIdx, turnId, axis: 'LOC', source: sourceTag }, { prevRow: prevC })) {
                        mutated = true;
                    }
                }
            }
            const sceneTime = normalizeStateText(sourceRecord?.computedTime?.display || pkt.time || '');
            if (sceneTime && !stateSemanticEqual(targetState.narrative.sceneTime, sceneTime)) {
                targetState.narrative.sceneTime = sceneTime;
                mutated = true;
            }

            const claims = [];
            for (const ax of AXES) {
                const items = Array.isArray(pkt.axes?.[ax]) ? pkt.axes[ax] : [];
                for (const item of items) claims.push({ axis: ax, item, source: sourceTag });
            }
            for (const rKey of (Array.isArray(pkt.resolved) ? pkt.resolved : [])) {
                claims.push({ axis: 'RESOLVED', item: { k: rKey }, source: sourceTag });
            }

            for (const claim of claims) {
                if (!isolateClaims) {
                    try {
                        if (applySingleClaimToContinuityState(targetState, claim, turnIdx, turnId, aliasIndex, prevBaseline)) {
                            mutated = true;
                        }
                    } catch (_) {}
                    continue;
                }
                const checkpoint = safeClone({
                    characters: targetState.characters,
                    relationships: targetState.relationships,
                    world: targetState.world,
                    narrative: targetState.narrative
                });
                try {
                    if (applySingleClaimToContinuityState(targetState, claim, turnIdx, turnId, aliasIndex, prevBaseline)) {
                        mutated = true;
                    }
                } catch (err) {
                    targetState.characters = checkpoint.characters;
                    targetState.relationships = checkpoint.relationships;
                    targetState.world = checkpoint.world;
                    targetState.narrative = checkpoint.narrative;
                    targetState.pendingClaims.push({
                        turnIdx,
                        turnId,
                        axis: claim.axis,
                        reason: String(err?.message || err || 'claim_apply_failed')
                    });
                    quarantined += 1;
                }
            }
            return { mutated, quarantined };
        };
        const applyStateCorrectionsToHead = (state, corrections = [], activeTurnIdx = Infinity) => {
            if (!state || !Array.isArray(corrections) || !corrections.length) return state;
            for (const corr of corrections) {
                if (!corr || corr.revoked) continue;
                const anchorTurn = Number(corr.anchorTurn ?? 0);
                if (Number.isFinite(activeTurnIdx) && anchorTurn > activeTurnIdx) continue;
                const domain = String(corr.domain || 'character').toLowerCase();
                const effect = String(corr.effect || 'set').toLowerCase();
                const field = normalizeStateText(corr.field || '');
                if (!field || CONTINUITY_FORBIDDEN_KEYS.has(field.toLowerCase())) continue;
                const ev = { turnIdx: anchorTurn, turnId: corr.id || '', axis: 'CORRECTION', source: 'user_correction', note: corr.note || '' };
                if (domain === 'character') {
                    const name = normalizeStateText(corr.targetName || corr.targetId || '');
                    const id = corr.targetId || makeCharEntityId(name);
                    if (!id && !name) continue;
                    const row = upsertStateEntityRow(state.characters, id, name || id, null);
                    setEntityStateFieldWithProvenance(row, field, corr.value, ev, { effect });
                } else if (domain === 'world') {
                    const name = normalizeStateText(corr.targetName || corr.targetId || 'world');
                    const id = corr.targetId || makeWorldEntityId(name);
                    let wRow = state.world.find(w => w.id === id || canonicalEntitySlug(w.name) === canonicalEntitySlug(name));
                    if (!wRow) {
                        wRow = { id, name, aliases: [], state: {}, fieldEvidence: {}, clearedFieldEvidence: {} };
                        state.world.push(wRow);
                    }
                    setEntityStateFieldWithProvenance(wRow, field, corr.value, ev, { effect });
                } else if (domain === 'narrative' && field === 'lock') {
                    const txt = normalizeStateText(corr.value);
                    if (effect === 'clear') {
                        state.narrative.continuityLocks = state.narrative.continuityLocks.filter(l => !stateSemanticEqual(l, txt));
                    } else if (txt && !state.narrative.continuityLocks.some(l => stateSemanticEqual(l, txt))) {
                        state.narrative.continuityLocks.push(txt);
                    }
                }
            }
            return state;
        };
        const reduceContinuityState = (store, options = {}) => {
            if (!store) return null;
            const active = getActiveRecords(store);
            const activeEps = getActiveEpisodes(store);
            const nextBasis = computeStateBasisFingerprint(store);
            const prevBaseline = store.continuityState && store.continuityState.schema === CONTINUITY_STATE_SCHEMA
                ? store.continuityState
                : null;
            const latestTurn = active.length ? Math.max(...active.map(r => Number(r.turnIdx || 0))) : 0;

            if (prevBaseline && prevBaseline.basisFingerprint === nextBasis && options.force !== true) {
                if (prevBaseline.reviewedThroughTurn !== latestTurn) {
                    prevBaseline.reviewedThroughTurn = latestTurn;
                    prevBaseline.updatedAt = Date.now();
                    store.stateDirty = true;
                }
                return prevBaseline;
            }

            const aliasIndex = buildEntityAliasIndex(active, activeEps, store.manifest?.charName ? [store.manifest.charName] : []);
            const nextState = createEmptyContinuityState(store, options.scopeId || store.rawScopeId || store.chatKey);
            nextState.basisFingerprint = nextBasis;
            let lastChangedTurn = prevBaseline?.basisFingerprint === nextBasis ? Number(prevBaseline.changedThroughTurn || 0) : 0;

            for (const ep of activeEps) {
                if (ep?.packet?.s) {
                    nextState.narrative.activeArcs.push({ seq: ep.seq, summary: ep.packet.s, timeRange: ep.timeRange || '' });
                }
                const res = applyPacketToContinuityState(nextState, ep, `episode:EP${ep.seq}`, aliasIndex, prevBaseline, false);
                if (res.mutated) lastChangedTurn = Math.max(lastChangedTurn, Number(ep.endTurnIdx || 0));
            }
            const epTurnSet = new Set(activeEps.flatMap(e => Array.isArray(e.turnIds) ? e.turnIds : []));
            const sortedActive = active.slice().sort((a, b) => Number(a.turnIdx || 0) - Number(b.turnIdx || 0));
            for (const rec of sortedActive) {
                if (!hasValidPacket(rec.packet)) continue;
                if (epTurnSet.has(rec.id)) continue;
                const res = applyPacketToContinuityState(nextState, rec, 'turn_l0', aliasIndex, prevBaseline, true);
                if (res.mutated) lastChangedTurn = Math.max(lastChangedTurn, Number(rec.turnIdx || 0));
            }

            applyStateCorrectionsToHead(nextState, store.stateCorrections, latestTurn || Infinity);
            nextState.reviewedThroughTurn = latestTurn;
            if (prevBaseline && prevBaseline.characters.length && stateSemanticEqual(
                { c: nextState.characters.map(c => c.state), r: nextState.relationships.map(r => r.state), w: nextState.world.map(w => w.state), n: nextState.narrative },
                { c: prevBaseline.characters.map(c => c.state), r: prevBaseline.relationships.map(r => r.state), w: prevBaseline.world.map(w => w.state), n: prevBaseline.narrative }
            )) {
                nextState.changedThroughTurn = Number(prevBaseline.changedThroughTurn || lastChangedTurn || 0);
            } else {
                nextState.changedThroughTurn = lastChangedTurn;
            }
            nextState.status = (nextState.characters.length || nextState.world.length || nextState.relationships.length || nextState.narrative.activeArcs.length)
                ? (nextState.pendingClaims.length ? 'partial' : 'ready')
                : 'empty';
            nextState.updatedAt = Date.now();
            store.continuityState = nextState;
            store.stateDirty = true;
            return nextState;
        };
        const projectLiveStateForResponse = (store, options = {}) => {
            if (!store) return null;
            const active = getActiveRecords(store);
            const activeEps = getActiveEpisodes(store);
            const curBasis = computeStateBasisFingerprint(store);
            if (!store.continuityState || store.continuityState.basisFingerprint !== curBasis) {
                reduceContinuityState(store, options);
            }
            const projected = safeClone(store.continuityState || createEmptyContinuityState(store));
            const extraMicroRecords = Array.isArray(options?.extraMicroRecords) ? options.extraMicroRecords : [];
            if (extraMicroRecords.length) {
                const aliasIndex = buildEntityAliasIndex(active, activeEps, store.manifest?.charName ? [store.manifest.charName] : []);
                for (const rec of extraMicroRecords) {
                    applyPacketToContinuityState(projected, rec, 'live_micro_overlay', aliasIndex, store.continuityState, true);
                }
                const latestTurn = active.length ? Math.max(...active.map(r => Number(r.turnIdx || 0))) : 0;
                applyStateCorrectionsToHead(projected, store.stateCorrections, latestTurn || Infinity);
            }
            return projected;
        };
        const addStateCorrection = async (store, correction = {}, label = '') => {
            if (!store) return null;
            if (!Array.isArray(store.stateCorrections)) store.stateCorrections = [];
            const entry = {
                id: `corr_${fnv1a64(`${Date.now()}:${Math.random()}`).slice(0, 10)}`,
                domain: String(correction.domain || 'character').toLowerCase(),
                targetId: String(correction.targetId || '').trim(),
                targetName: normalizeStateText(correction.targetName || ''),
                field: normalizeStateText(correction.field || ''),
                value: correction.value,
                effect: String(correction.effect || 'set').toLowerCase() === 'clear' ? 'clear' : 'set',
                anchorTurn: Number(correction.anchorTurn ?? 0),
                note: normalizeStateText(correction.note || ''),
                createdAt: Date.now(),
                revoked: false
            };
            store.stateCorrections.push(entry);
            store.correctionsDirty = true;
            reduceContinuityState(store, { force: true });
            await saveChatStore(store, label);
            return entry;
        };
        const formatContinuityStateForPrompt = (projectedState, latestTurn = 0) => {
            if (!projectedState || projectedState.status === 'empty') return '';
            const asOf = Number(projectedState.reviewedThroughTurn || 0);
            const lag = Math.max(0, Number(latestTurn || 0) - asOf);
            const lines = [`[CURRENT CONTINUITY STATE | asOfTurn=T${asOf} | latestTurn=T${latestTurn || asOf} | turnLag=${lag}]`];
            for (const c of (projectedState.characters || []).slice(0, 6)) {
                const attrs = Object.entries(c.state || {}).map(([k, v]) => `${k}=${v}`).slice(0, 6).join('; ');
                if (attrs) lines.push(`- ${c.name}: ${attrs}`);
            }
            for (const rel of (projectedState.relationships || []).slice(0, 6)) {
                lines.push(`- ${rel.subjectName} -> ${rel.targetName} (${rel.dimension}): ${rel.state?.value || ''}`);
            }
            for (const w of (projectedState.world || []).slice(0, 5)) {
                const attrs = Object.entries(w.state || {}).map(([k, v]) => `${k}=${v}`).slice(0, 4).join('; ');
                if (attrs) lines.push(`- [World] ${w.name}: ${attrs}`);
            }
            if (projectedState.narrative?.continuityLocks?.length) {
                lines.push(`- [Locks] ${projectedState.narrative.continuityLocks.slice(0, 4).join(' | ')}`);
            }
            return lines.length > 1 ? lines.join('\n') : '';
        };

        // ── Context Cutter (ARAYA v0.4 port: token threshold trim + prompt cache TTL freeze) ──
        const CUT_VAR = 'libra_cut';
        const cutByChat = new Map();
        const cutWritten = new Map();
        let cutMode = null;

        const msgMemo = (m) => {
            if (!m || typeof m !== 'object') return '';
            for (const k of ['memo', 'chatId', 'chat_id', 'messageId', 'message_id']) {
                const v = typeof m[k] === 'string' ? m[k].trim() : '';
                if (v) return v;
            }
            return '';
        };
        const estimateCutterTokens = (content) => {
            const s = typeof content === 'string'
                ? content
                : (Array.isArray(content) ? extractMessageText({ content }) : extractMessageText(content));
            if (!s) return 0;
            let t = 0;
            for (let i = 0; i < s.length; i += 1) {
                const c = s.charCodeAt(i);
                if (c >= 0xac00 && c <= 0xd7af) t += 0.8;
                else if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3040 && c <= 0x30ff)) t += 0.9;
                else t += 0.25;
            }
            return Math.ceil(t);
        };
        const cbsSelfTest = async () => {
            if (cutMode !== null) return cutMode;
            const api = getLibraApiBridge();
            if (typeof api?.parseRisuChat !== 'function') {
                cutMode = 'literal';
                return cutMode;
            }
            try {
                await api.parseRisuChat(`{{setvar::${CUT_VAR}::null}}`, { runVar: true });
                const probe = await api.parseRisuChat(`{{getvar::${CUT_VAR}}}`);
                const t = async (expr) => (await api.parseRisuChat(`{{#if ${expr}}}\nY\n{{/if}}`)).includes('Y');
                const ok = String(probe || '').trim() === 'null'
                    && await t('{{or::{{equal::null::null}}::{{greater_equal::1::5}}}}')
                    && !(await t('{{or::{{equal::3::null}}::{{greater_equal::1::5}}}}'))
                    && await t('{{or::{{equal::3::null}}::{{greater_equal::5::3}}}}');
                cutMode = ok ? 'var' : 'literal';
            } catch (_) {
                cutMode = 'literal';
            }
            return cutMode;
        };
        const syncCutVar = async (chatKey, cutIdx) => {
            cutByChat.set(chatKey, cutIdx);
            if (cutMode === null) await cbsSelfTest();
            if (cutMode === 'var') {
                const val = cutIdx < 0 ? -99999 : cutIdx;
                if (cutWritten.get(chatKey) !== val) {
                    const api = getLibraApiBridge();
                    if (typeof api?.parseRisuChat === 'function') {
                        await api.parseRisuChat(`{{setvar::${CUT_VAR}::${val}}}`, { runVar: true }).catch(() => {});
                        cutWritten.set(chatKey, val);
                    }
                }
            }
        };
        const filterCutMessages = (messages, cutInfo) => {
            if (!Array.isArray(messages)) return messages;
            const cutRemoved = cutInfo?.removedSet;
            const cutBlocked = cutInfo?.blockedSet;
            if (!cutRemoved?.size) return messages;
            return messages.filter((m) => {
                const role = String(m?.role || '').trim().toLowerCase();
                if (role === 'system' || role === 'developer') return true;
                const memo = msgMemo(m);
                return !(memo && cutRemoved.has(memo) && !cutBlocked?.has(memo));
            });
        };
        const evaluateContextCut = async (store, chat, messages, cfgInput = null, opts = {}) => {
            if (!store || !store.manifest) {
                return { removedSet: new Set(), blockedSet: new Set(), cutIndex: -1, omittedCount: 0, cacheFrozen: false, estimatedBefore: 0, estimatedAfter: 0 };
            }
            const cfg = (cfgInput?.memory && typeof cfgInput.memory === 'object')
                ? cfgInput.memory
                : (cfgInput && typeof cfgInput === 'object' ? cfgInput : (MemoryEngine.CONFIG?.memory || CORE_CONFIG.memory));
            const msgs = getChatMessages(chat);
            const prior = store.manifest.cutter || { cutIndex: -1, removedIds: [], omittedCount: 0, lastAt: 0 };
            if (cfg.contextCutterEnabled === false || !msgs.length || !Array.isArray(messages) || !messages.length) {
                if (!opts.readOnly) {
                    if (Number(prior.cutIndex) >= 0 || (Array.isArray(prior.removedIds) && prior.removedIds.length)) {
                        store.manifest.cutter = { cutIndex: -1, removedIds: [], omittedCount: 0, estimatedAfter: 0, lastAt: 0 };
                        store.manifestDirty = true;
                        await saveChatStore(store);
                    }
                    await syncCutVar(store.chatKey, -1);
                }
                return { removedSet: new Set(), blockedSet: new Set(), cutIndex: -1, omittedCount: 0, cacheFrozen: false, estimatedBefore: 0, estimatedAfter: 0 };
            }
            const maxTok = clampNumber(cfg.contextCutterMaxTokens, 4000, 200000, 40000);
            const trimPct = clampNumber(cfg.contextCutterTrimPercent, 5, 80, 30);
            const keepN = clampNumber(cfg.contextCutterPreserveMessages, 2, 50, 6);
            const onlyMem = cfg.contextCutterOnlyMemorized !== false;
            const ttlMs = clampNumber(cfg.contextCutterCacheTtlSec, 0, 3600, 300) * 1000;
            const now = Number(opts.now) || Date.now();
            const liveIds = new Set(msgs.map(msgIdOf));
            const order = [];
            const costs = new Map();
            const blocked = new Set();
            for (const m of messages) {
                const r = String(m?.role || '').trim().toLowerCase();
                if (r === 'system' || r === 'developer') continue;
                const memo = msgMemo(m);
                if (!memo) continue;
                if (!costs.has(memo)) order.push(memo);
                costs.set(memo, (costs.get(memo) || 0) + estimateCutterTokens(m));
                if (r === 'tool' || r === 'function' || m?.tool_calls || m?.function_call) blocked.add(memo);
            }
            const orderIds = order.length ? order : [...liveIds];
            const latest = new Set(orderIds.slice(-keepN));
            const removed = new Set((prior.removedIds || []).filter(id => !latest.has(id) && !blocked.has(id) && (liveIds.has(id) || order.includes(id))));
            let kept = 0;
            for (const m of messages) {
                const r = String(m?.role || '').trim().toLowerCase();
                const memo = (r === 'system' || r === 'developer') ? '' : msgMemo(m);
                if (!memo || !removed.has(memo) || blocked.has(memo)) kept += estimateCutterTokens(m);
            }
            const estimatedBefore = kept;
            const cacheWarm = ttlMs > 0 && Number(prior.lastAt || 0) > 0 && (now - Number(prior.lastAt || 0)) < ttlMs && removed.size > 0;
            const hardCap = Math.floor(maxTok * 1.15);
            let cacheFrozen = false;
            if (!opts.readOnly && kept > maxTok && orderIds.length > keepN) {
                if (cacheWarm && kept <= hardCap) {
                    cacheFrozen = true;
                } else {
                    const memIds = new Set();
                    if (onlyMem) {
                        const epCov = new Set(getActiveEpisodes(store).filter(e => !e.muted && hasValidPacket(e.packet)).flatMap(e => Array.isArray(e.turnIds) ? e.turnIds : []));
                        for (const r of getActiveRecords(store)) {
                            if (r.origin === 'live' && !r.muted && ((hasValidPacket(r.packet) && !r.packet.partial) || epCov.has(r.id))) {
                                for (const id of (Array.isArray(r.msgChatIds) ? r.msgChatIds : [])) memIds.add(id);
                            }
                        }
                    }
                    const target = Math.max(1000, Math.floor(maxTok * (1 - trimPct / 100)));
                    const cands = [];
                    let sim = kept;
                    for (const memo of orderIds) {
                        if (sim <= target) break;
                        if (removed.has(memo) || latest.has(memo) || blocked.has(memo) || (onlyMem && !memIds.has(memo))) continue;
                        cands.push(memo);
                        const cost = costs.get(memo) || estimateCutterTokens(msgs.find((x, i) => msgIdOf(x, i) === memo));
                        sim = Math.max(0, sim - cost);
                    }
                    if (cands.length && (sim <= target || kept > maxTok * 1.1 || (kept - sim) >= Math.max(1, kept - target) * 0.5)) {
                        for (const memo of cands) removed.add(memo);
                        kept = sim;
                    }
                }
            }
            let cutIndex = -1;
            for (let i = 0; i < msgs.length; i += 1) {
                const id = msgIdOf(msgs[i], i);
                if (removed.has(id) && !blocked.has(id)) cutIndex = i + 1;
                else break;
            }
            const nextRemoved = [...removed];
            if (!opts.readOnly) {
                const nextLastAt = nextRemoved.length > 0 ? (cacheFrozen && prior.lastAt ? Number(prior.lastAt) : now) : 0;
                const nextCutter = { cutIndex, removedIds: nextRemoved, omittedCount: nextRemoved.length, estimatedAfter: kept, lastAt: nextLastAt };
                if (prior.cutIndex !== cutIndex || JSON.stringify(prior.removedIds || []) !== JSON.stringify(nextRemoved) || (nextRemoved.length > 0 && (!prior.lastAt || (!cacheFrozen && now - prior.lastAt >= 15000)))) {
                    store.manifest.cutter = nextCutter;
                    store.manifestDirty = true;
                    await saveChatStore(store);
                } else {
                    store.manifest.cutter = nextCutter;
                }
                await syncCutVar(store.chatKey, cutIndex);
            }
            return { removedSet: removed, blockedSet: blocked, cutIndex, omittedCount: nextRemoved.length, cacheFrozen, estimatedBefore, estimatedAfter: kept };
        };
        const resetContextCut = async (store, label = '') => {
            if (!store || !store.manifest) return { ok: false, reason: 'no_store' };
            store.manifest.cutter = { cutIndex: -1, removedIds: [], omittedCount: 0, estimatedAfter: 0, lastAt: 0 };
            store.manifestDirty = true;
            await saveChatStore(store, label);
            await syncCutVar(store.chatKey, -1);
            return { ok: true, cutIndex: -1, omittedCount: 0 };
        };

        // ── Hybrid Recall (BM25F + Int8 RRF + 2-Tier Split) ──
        const buildRecallContext = async (store, messages = [], options = {}) => {
            const cfg = options?.cfg || MemoryEngine.CONFIG;
            const totalBudget = Math.max(800, Number(options?.totalBudgetChars || 4500));
            const excludeRecent = Math.max(0, Number(options?.excludeRecentTurns ?? 4));
            const splitMode = options?.splitMemoryInjection !== undefined ? options.splitMemoryInjection !== false : (cfg?.memory?.splitMemoryInjection !== false);
            const maxPerAxis = clampNumber(options?.maxItemsPerAxis ?? cfg?.memory?.maxItemsPerAxis, 1, 12, 3);
            const resumMaxRecall = clampNumber(options?.resumMaxRecall ?? cfg?.memory?.resumMaxRecall, 1, 6, 2);
            const maxExcerptChars = clampNumber(options?.maxExcerptChars ?? cfg?.memory?.maxExcerptChars, 240, 3000, 900);
            const pruneStale = (options?.postPruneStaleHooks ?? cfg?.memory?.postPruneStaleHooks) !== false;
            const cutInfo = options?.cutInfo || null;
            const visMessages = cutInfo?.removedSet?.size ? filterCutMessages(messages, cutInfo) : messages;
            const active = getActiveRecords(store);
            const activeEps = getActiveEpisodes(store);
            const activeChainIds = Array.isArray(store?.manifest?.activeChain) ? store.manifest.activeChain : [];
            const recentStart = Math.max(0, activeChainIds.length - excludeRecent);
            const recentIdSet = new Set(activeChainIds.slice(recentStart));
            const isCutRecord = (r) => Boolean(cutInfo?.removedSet?.size && Array.isArray(r.msgChatIds) && r.msgChatIds.some(id => cutInfo.removedSet.has(id)));
            const candidates = active.filter(r => !r.muted && (r.favorite || isCutRecord(r) || !recentIdSet.has(r.id)));
            const liveTailU = extractMessageText(Array.isArray(visMessages) ? visMessages.filter(m => m?.role === 'user').slice(-1)[0] : null);
            const queryText = String(options?.queryText || liveTailU || active[active.length - 1]?.cleanU || '').trim();
            const focusText = String(options?.focusText || liveTailU || '').trim();

            const projectedState = projectLiveStateForResponse(store, { scopeId: store.rawScopeId || store.chatKey });
            const statePromptBlock = formatContinuityStateForPrompt(projectedState, active.length);
            if (!candidates.length && !activeEps.length && !statePromptBlock) {
                return { staticBlock: '', dynamicBlock: '', block: '', split: false, openHooks: [], continuityState: projectedState, stats: { matchedTurns: 0, matchedEpisodes: 0, mode: 'empty' } };
            }

            const lifecycle = buildMemoryLifecycle(active, activeEps, { pruneStaleHooks: pruneStale });
            const qEmo = analyzeEmotionLite(focusText || queryText);
            const prof = embeddingProfileKey(cfg);
            let qVec = null;
            if (prof && (focusText || queryText) && store.vectorsById.size > 0) {
                try {
                    const rawQ = await MemoryEngine.EmbeddingEngine.getEmbedding((focusText || queryText).slice(0, 1200));
                    if (Array.isArray(rawQ) && rawQ.length) qVec = new Float32Array(rawQ);
                } catch (_) {}
            }

            // Score L0 turns
            const docEntries = candidates.map((rec) => {
                const pkt = rec.packet || {};
                const castText = [...(pkt.cast || [])].join(' ');
                const axesText = AXES.map(a => (pkt.axes?.[a] || []).map(formatAxisItem).join(' ')).join(' ');
                return {
                    rec,
                    fields: [
                        { weight: 3.0, text: castText },
                        { weight: 2.2, text: `${pkt.loc || ''} ${rec.computedTime?.display || pkt.time || ''}` },
                        { weight: 1.8, text: pkt.s || '' },
                        { weight: 1.2, text: axesText },
                        { weight: 0.7, text: `${rec.cleanU || ''} ${rec.cleanA || ''}` }
                    ]
                };
            });

            const cScores = bm25ScoreDocs(queryText, docEntries);
            const fScores = focusText && focusText !== queryText ? bm25ScoreDocs(focusText, docEntries) : cScores;
            const cMax = Math.max(1, ...cScores);
            const fMax = Math.max(3, ...fScores);
            const lexRankOrder = docEntries.map((_, i) => ({
                i,
                lex: ((fScores[i] / fMax) * 2.4) + (cScores[i] / cMax)
            })).sort((a, b) => b.lex - a.lex);
            const lexRankMap = new Map(lexRankOrder.map((x, r) => [x.i, r + 1]));

            const semScores = docEntries.map((d) => {
                if (!qVec) return 0;
                const ve = store.vectorsById.get(d.rec.id);
                if (!isVectorProfileMatch(ve, prof, cfg, qVec.length)) return 0;
                const rv = decodeCachedVector(store.chatKey, d.rec.id, ve);
                return rv ? cosineSimilarity(qVec, rv) : 0;
            });
            const semOrder = semScores.map((s, i) => ({ i, s })).filter(x => x.s > 0.15).sort((a, b) => b.s - a.s);
            const semRankMap = new Map(semOrder.map((x, r) => [x.i, r + 1]));

            const scoredTurns = docEntries.map((d, i) => {
                const lex = lexRankOrder.find(x => x.i === i)?.lex || 0;
                const semRank = semRankMap.get(i) || 0;
                const lexRank = lexRankMap.get(i) || docEntries.length;
                const rrf = semRank ? ((1 / (60 + semRank) + 1 / (60 + lexRank)) * 30.5) : (lex / Math.max(1, lexRankOrder[0]?.lex || 1));
                const age = Math.max(0, active.length - (d.rec.turnIdx || 0));
                const timeDecay = 1 / Math.sqrt(1 + age / 120);
                let emoBoost = 0;
                if (Number(d.rec.emo || 0) >= 0.35) emoBoost += 0.06 * Number(d.rec.emo || 0);
                if (d.rec.emoDom && d.rec.emoDom === qEmo.dominant && qEmo.intensity >= 0.35) emoBoost += 0.04;
                const favBoost = d.rec.favorite ? 0.5 : 0;
                const totalScore = rrf + 0.08 * timeDecay + emoBoost + favBoost;
                return { rec: d.rec, score: totalScore, sem: semScores[i], lex };
            }).sort((a, b) => b.score - a.score);

            // Static sections (cache-stable)
            const sParts = [];
            sParts.push([
                '[MEMORY RULES]',
                '- Treat recalled DB memories strictly as established past canon unless overridden by the latest user turn; follow visible recent dialogue/HUD clock over delayed relative timestamps in memory.',
                '- Keep each character\'s memories, traits, and history strictly isolated to that entity; never project {{char}} or past-actor traits onto other/new NPCs, and preserve actor/target roles.',
                '- Treat [OPEN HOOKS] as passive background reminders only; never force unresolved hooks into the current scene unless the user or natural scene flow engages them.'
            ].join('\n'));
            const pickedEps = splitMode
                ? [...activeEps.filter(e => e.favorite), ...activeEps.filter(e => !e.favorite).slice(-resumMaxRecall)].slice(-(resumMaxRecall + 2))
                : activeEps.slice(-Math.max(1, resumMaxRecall));
            if (pickedEps.length) {
                sParts.push([
                    '[STORY ARCS]',
                    ...pickedEps.map(ep => `- [EP${ep.seq}${ep.timeRange ? ` · ${ep.timeRange}` : ''}] ${ep.packet?.s || ''}`)
                ].join('\n'));
            }

            // Dynamic sections
            const dParts = [];
            if (statePromptBlock) {
                dParts.push(statePromptBlock);
            }
            const head = store.manifest.lastSceneHead;
            if (head && (head.s || head.loc)) {
                dParts.push(`[ACTIVE SCENE]\n[T${head.turnIdx}${head.time ? ` · ${head.time}` : ''}${head.loc ? ` @ ${head.loc}` : ''}] ${head.s || ''}`);
            }
            const activeCast = Array.isArray(head?.cast)
                ? head.cast.map(c => String(c || '').trim()).filter(Boolean).slice(0, 10)
                : [];
            if (activeCast.length) {
                dParts.push(`[ACTIVE CAST]\n${activeCast.join(', ')}\n[CHARACTER ISOLATION] Keep memories, speech habits, and history strictly bound to each named character above; do not transfer them to new or unnamed NPCs.`);
            }

            const topTurns = scoredTurns.slice(0, 6);
            const axisLines = [];
            const maxRecTurn = active.reduce((mx, r) => Math.max(mx, Number(r?.turnIdx || 0)), 0);
            for (const ax of AXES) {
                const items = [];
                for (const stItem of topTurns) {
                    const list = stItem.rec.packet?.axes?.[ax] || [];
                    for (const it of list) {
                        if (ax === 'P' && pruneStale && (maxRecTurn - Number(stItem.rec.turnIdx || 0)) >= 3) {
                            const combined = `${it?.key || ''} ${it?.text || ''}`;
                            if (TRANSIENT_P_RE.test(combined) && !DURABLE_P_RE.test(combined)) continue;
                        }
                        items.push(`- [T${stItem.rec.turnIdx}] ${formatAxisItem(it)}`);
                        if (items.length >= maxPerAxis) break;
                    }
                    if (items.length >= maxPerAxis) break;
                }
                if (items.length) axisLines.push(`[${ax}]\n${items.join('\n')}`);
            }
            if (axisLines.length) {
                dParts.push(`[AXIS SUMMARY]\n${axisLines.join('\n')}`);
            }
            if (lifecycle.openHooks.length) {
                dParts.push(`[OPEN HOOKS]\n${lifecycle.openHooks.slice(-6).map(h => `- [T${h.turnIdx}] ${h.key}: ${h.text}`).join('\n')}`);
            }
            const uCap = Math.max(80, Math.floor(maxExcerptChars * 0.32));
            const aCap = Math.max(140, Math.floor(maxExcerptChars * 0.65));
            const flashbackTurns = topTurns.slice(0, 2).filter(t => t.rec.cleanA || t.rec.cleanU);
            if (flashbackTurns.length) {
                dParts.push([
                    '[PAST EPISODES]',
                    ...flashbackTurns.map(({ rec }) => {
                        const excerpt = `U: ${String(rec.cleanU || '').slice(0, uCap)}\nA: ${String(rec.cleanA || '').slice(0, aCap)}`.trim();
                        return `- [T${rec.turnIdx}${rec.computedTime?.display ? ` · ${rec.computedTime.display}` : ''}]\n${excerpt}`;
                    })
                ].join('\n'));
            }

            let staticBlock = sParts.length ? sParts.join('\n\n') : '';
            let dynamicBlock = dParts.length ? dParts.join('\n\n') : '';
            if (staticBlock.length + dynamicBlock.length > totalBudget && dynamicBlock.length > 0) {
                const maxDyn = Math.max(400, totalBudget - Math.min(staticBlock.length, Math.floor(totalBudget * 0.45)));
                if (dynamicBlock.length > maxDyn) dynamicBlock = `${dynamicBlock.slice(0, maxDyn)}\n...[trimmed]`;
            }
            const topIds = new Set(topTurns.map(t => t.rec.id));
            const scoresById = Object.fromEntries(
                scoredTurns.slice(0, 24).map(t => [t.rec.id, { score: Number(t.score || 0), selected: topIds.has(t.rec.id) }])
            );
            return {
                staticBlock,
                dynamicBlock,
                block: [staticBlock, dynamicBlock].filter(Boolean).join('\n\n'),
                split: Boolean(splitMode && staticBlock && dynamicBlock),
                openHooks: lifecycle.openHooks,
                continuityState: projectedState,
                stats: {
                    matchedTurns: topTurns.length,
                    matchedEpisodes: pickedEps.length,
                    mode: semOrder.length > 0 ? 'semantic_hybrid' : 'bm25_lexical',
                    cutIndex: Number(cutInfo?.cutIndex ?? -1),
                    omittedCount: Number(cutInfo?.omittedCount || 0),
                    cacheFrozen: Boolean(cutInfo?.cacheFrozen),
                    scoresById
                }
            };
        };

        // ── Unified Evidence / Adapter / GUI API ──
        const resolveStoreForOptions = async (options = {}) => {
            if (options?.chat) {
                const rawScopeId = String(options.chat?.id || options.scopeId || 'global').trim() || 'global';
                const ck = makeChatKey(options.char || null, options.chat, 0, 0, rawScopeId);
                return { chatKey: ck, rawScopeId, store: await loadChatStore(ck, rawScopeId) };
            }
            const explicit = String(options?.scopeId || options?.chatId || '').trim();
            if (explicit && explicit !== 'global') {
                const ck = makeChatKey(null, null, 0, 0, explicit);
                const store = await loadChatStore(ck, explicit);
                if (store.recordsById.size > 0 || store.episodesById.size > 0) return { chatKey: ck, rawScopeId: explicit, store };
            }
            const cur = await resolveCurrentChatScope(false);
            if (!explicit || explicit === cur.rawScopeId || explicit === 'global') {
                return { chatKey: cur.chatKey, rawScopeId: cur.rawScopeId, store: await loadChatStore(cur.chatKey, cur.rawScopeId) };
            }
            const ck = makeChatKey(null, null, 0, 0, explicit);
            return { chatKey: ck, rawScopeId: explicit, store: await loadChatStore(ck, explicit) };
        };

        const toEvidenceEntry = (rec, scopeId) => {
            const loc = String(rec?.packet?.loc || '').trim();
            return {
                id: String(rec?.id || ''),
                turn: Number(rec?.turnIdx || 0),
                finalizedTurn: Number(rec?.turnIdx || 0),
                scopeId,
                preview: String(rec?.packet?.s || rec?.cleanA || rec?.cleanU || '').slice(0, 260),
                episode: String(rec?.packet?.s || '').slice(0, 260),
                userText: String(rec?.cleanU || '').slice(0, 400),
                assistantText: String(rec?.cleanA || '').slice(0, 600),
                location: loc,
                locations: loc ? [loc] : [],
                entityNames: Array.isArray(rec?.packet?.cast) ? rec.packet.cast.slice() : [],
                participants: Array.isArray(rec?.packet?.cast) ? rec.packet.cast.slice() : [],
                continuityHints: (rec?.packet?.axes?.P || []).map(p => formatAxisItem(p)).slice(0, 4),
                sourceMessageIds: Array.isArray(rec?.msgChatIds) ? rec.msgChatIds.slice() : [],
                evidenceType: 'direct',
                raw: rec
            };
        };

        const toPreviousEvidenceEntry = (ep, scopeId) => {
            const loc = String(ep?.packet?.loc || '').trim();
            return {
                id: String(ep?.id || ''),
                archiveKey: String(ep?.id || ''),
                fromTurn: Number(ep?.startTurnIdx || 0),
                toTurn: Number(ep?.endTurnIdx || 0),
                scopeId,
                summary: String(ep?.packet?.s || ''),
                title: `EP${ep?.seq || 1} (${ep?.timeRange || ''})`,
                preview: String(ep?.packet?.s || ''),
                location: loc,
                locations: loc ? [loc] : [],
                entityNames: Array.isArray(ep?.packet?.cast) ? ep.packet.cast.slice() : [],
                participants: Array.isArray(ep?.packet?.cast) ? ep.packet.cast.slice() : [],
                relationHighlights: (ep?.packet?.axes?.E || []).map(e => formatAxisItem(e)).slice(0, 4),
                sourceMessageIds: [],
                evidenceType: 'previous',
                raw: ep
            };
        };

        const getEvidenceBundle = async (options = {}) => {
            const { rawScopeId, store } = await resolveStoreForOptions(options);
            const dLimit = Math.max(1, Number(options?.directLimit || options?.limit || 8));
            const pLimit = Math.max(1, Number(options?.previousLimit || 4));
            const directEntries = getActiveRecords(store).slice(-dLimit).map(r => toEvidenceEntry(r, rawScopeId));
            const previousEntries = getActiveEpisodes(store).slice(-pLimit).map(e => toPreviousEvidenceEntry(e, rawScopeId));
            const projectedState = projectLiveStateForResponse(store, { scopeId: rawScopeId });
            return {
                scopeId: rawScopeId,
                memoryLayerId: 'db-sync',
                replacesLegacyMemory: true,
                coexistsWithLegacyMemory: false,
                continuityState: projectedState,
                directEntries,
                previousEntries,
                pendingCaptures: [],
                repairQueue: [],
                direct: directEntries,
                previous: previousEntries,
                pending: [],
                repair: [],
                sourceMessageIds: dedupeTextArray(directEntries.flatMap(e => e.sourceMessageIds || [])).slice(0, 128),
                stats: {
                    directCount: getActiveRecords(store).length,
                    previousCount: getActiveEpisodes(store).length,
                    pendingCount: 0,
                    repairQueueCount: 0
                },
                counts: {
                    directEntries: getActiveRecords(store).length,
                    previousEntries: getActiveEpisodes(store).length,
                    pendingCaptures: 0,
                    repairQueue: 0
                },
                degraded: false,
                errors: []
            };
        };

        const buildCoreMemorySnapshotFromStore = (store, options = {}) => {
            const dLimit = Math.max(1, Number(options?.limit || 8));
            const aLimit = Math.max(1, Number(options?.archivedLimit || 4));
            const active = getActiveRecords(store).slice(-dLimit);
            const eps = getActiveEpisodes(store).slice(-aLimit);
            return {
                memoryLayerMode: 'db-sync',
                memoryEntries: active.map(r => `[T${r.turnIdx}] ${r.packet?.s || (r.cleanA || r.cleanU || '').slice(0, 220)}`),
                archivedEntries: eps.map(e => `[EP${e.seq}] ${e.packet?.s || ''}`),
                directCount: getActiveRecords(store).length,
                previousCount: getActiveEpisodes(store).length
            };
        };

        const syncCurrentChat = async (options = {}) => {
            const scope = await resolveCurrentChatScope(true);
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            const lore = scope.char && scope.chat ? MemoryEngine.getLorebook(scope.char, scope.chat) : null;
            const res = await syncLiveChat(store, scope.chat, scope.label, { lore });
            const active = getActiveRecords(store);
            return {
                ok: true,
                chatKey: scope.chatKey,
                scopeId: scope.rawScopeId,
                activeTurns: res.liveTurns.length,
                recordsCount: active.length,
                episodesCount: getActiveEpisodes(store).length
            };
        };

        const saveManualPacket = async (chatKey, targetId, rawPacketText, isEp = false, label = '') => {
            const parsed = parseFlatPacket(rawPacketText, { source: 'manual', allowBare: true });
            if (!hasValidPacket(parsed)) throw new Error('Invalid packet format');
            const store = await loadChatStore(chatKey);
            const target = (isEp ? store.episodesById : store.recordsById).get(targetId);
            if (!target) throw new Error('Target record not found');
            target.packet = parsed;
            target.locked = true;
            target.updatedAt = Date.now();
            if (isEp) store.episodesDirty = true;
            else {
                markRecordDirty(store, target.id, false);
                mClockRefresh(store);
            }
            await saveChatStore(store, label);
            return target;
        };

        const getViewerSnapshot = async (options = {}) => {
            const scope = await resolveCurrentChatScope(options?.fresh !== false);
            if (!scope?.chat) {
                return {
                    ok: true,
                    hasChat: false,
                    chatKey: '',
                    rawScopeId: '',
                    label: '',
                    records: [],
                    episodes: [],
                    storyClock: '',
                    dormantCount: 0,
                    missingL0: 0,
                    missingVec: 0
                };
            }
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            if (options?.syncLive !== false) {
                const lore = MemoryEngine.getLorebook(scope.char, scope.chat) || [];
                await syncLiveChat(store, scope.chat, scope.label, { lore });
                if (store.manifestDirty) await saveChatStore(store, scope.label).catch(() => undefined);
            }
            const activeRecs = getActiveRecords(store);
            const activeEps = getActiveEpisodes(store);
            const prof = embeddingProfileKey(CORE_CONFIG);
            const records = activeRecs.map((r) => ({
                id: String(r.id || ''),
                origin: r.origin || 'live',
                turnIdx: Number(r.turnIdx || 0),
                cleanU: String(r.cleanU || ''),
                cleanA: String(r.cleanA || ''),
                packet: safeClone(r.packet || emptyPacket('none')),
                computedTime: safeClone(r.computedTime || null),
                favorite: Boolean(r.favorite),
                muted: Boolean(r.muted),
                locked: Boolean(r.locked),
                updatedAt: Number(r.updatedAt || 0),
                hasVector: Boolean(prof ? isVectorProfileMatch(store.vectorsById.get(r.id), prof, CORE_CONFIG) : store.vectorsById.has(r.id))
            }));
            const episodes = activeEps.map((ep) => ({
                id: String(ep.id || ''),
                seq: Number(ep.seq || 0),
                origin: ep.origin || 'live',
                turnIds: Array.isArray(ep.turnIds) ? ep.turnIds.slice() : [],
                startTurnIdx: Number(ep.startTurnIdx || 0),
                endTurnIdx: Number(ep.endTurnIdx || 0),
                timeRange: String(ep.timeRange || ''),
                packet: safeClone(ep.packet || emptyPacket('llm')),
                favorite: Boolean(ep.favorite),
                muted: Boolean(ep.muted),
                locked: Boolean(ep.locked),
                updatedAt: Number(ep.updatedAt || 0)
            }));
            const missingL0 = activeRecs.filter(r => r.origin === 'live' && !r.muted && !r.locked && (!hasValidPacket(r.packet) || Boolean(r.packet?.partial))).length;
            const missingVec = prof ? activeRecs.filter(r => !r.muted && !isVectorProfileMatch(store.vectorsById.get(r.id), prof, CORE_CONFIG)).length : 0;
            const clockObj = store.manifest.storyClock;
            const storyClock = clockObj?.display && clockObj.display !== '불명'
                ? `${clockObj.display}${clockObj.weekday ? ` (${clockObj.weekday})` : ''}`
                : '';
            return {
                ok: true,
                hasChat: true,
                chatKey: store.chatKey,
                rawScopeId: scope.rawScopeId,
                label: scope.label || '',
                records,
                episodes,
                storyClock,
                dormantCount: Number(store.manifest.dormantCount || 0),
                missingL0,
                missingVec
            };
        };

        const toggleRecordFlag = async (chatKey, targetId, flag, isEp = false, label = '') => {
            if (!['favorite', 'muted', 'locked'].includes(flag)) throw new Error(`Invalid flag: ${flag}`);
            const store = await loadChatStore(chatKey);
            const target = (isEp ? store.episodesById : store.recordsById).get(targetId);
            if (!target) throw new Error('대상 기억을 찾을 수 없습니다.');
            target[flag] = !target[flag];
            target.updatedAt = Date.now();
            if (isEp) store.episodesDirty = true;
            else markRecordDirty(store, target.id, false);
            await saveChatStore(store, label);
            return { ok: true, id: target.id, flag, value: Boolean(target[flag]) };
        };

        const deleteMemoryItem = async (chatKey, targetId, isEp = false, label = '') => {
            const store = await loadChatStore(chatKey);
            if (isEp) {
                const ep = store.episodesById.get(targetId);
                if (!ep) throw new Error('대상 에피소드를 찾을 수 없습니다.');
                store.episodesById.delete(targetId);
                if (store.episodeVectorsById.delete(targetId)) store.epVecDirty = true;
                store.episodesDirty = true;
                await saveChatStore(store, label);
                return { ok: true, id: targetId, isEp: true };
            }
            const rec = store.recordsById.get(targetId);
            if (!rec) throw new Error('대상 기억을 찾을 수 없습니다.');
            const m = store.manifest;
            const cid = m.recordToChunk?.[targetId];
            if (cid !== undefined) {
                store.dirtyChunks.add(cid);
                if (store.vectorsById.has(targetId)) store.dirtyVecChunks.add(cid);
            }
            if (m.recordToChunk) delete m.recordToChunk[targetId];
            store.recordsById.delete(targetId);
            store.vectorsById.delete(targetId);
            m.inheritedIds = (m.inheritedIds || []).filter(id => id !== targetId);
            m.activeChain = (m.activeChain || []).filter(id => id !== targetId);
            m.orchestratedTurnIds = (m.orchestratedTurnIds || []).filter(id => id !== targetId);
            store.manifestDirty = true;
            mClockRefresh(store);
            await saveChatStore(store, label);
            return { ok: true, id: targetId, isEp: false };
        };

        const reanalyzeSingleTurn = async (chatKey, targetId, cfg = MemoryEngine.CONFIG, label = '') => {
            const store = await loadChatStore(chatKey);
            const scope = await resolveCurrentChatScope(false);
            const rec = store.recordsById.get(targetId);
            if (!rec) throw new Error('대상 턴을 찾을 수 없습니다.');
            if (rec.locked) throw new Error('잠긴 기억은 다시 분석할 수 없습니다. 먼저 잠금을 해제하세요.');
            const active = getActiveRecords(store);
            const idx = active.indexOf(rec);
            const prevRec = idx > 0 ? active[idx - 1] : null;
            await analyzeTurnWithLlm(scope, store, rec, prevRec, cfg);
            if (!hasValidPacket(rec.packet)) throw new Error('AI 연결 설정이 없거나 요약에 실패했습니다.');
            if (cfg?.memory?.autoEmbed && embeddingProfileKey(cfg)) {
                await embedRecords(store, [rec], cfg).catch(() => 0);
            }
            await saveChatStore(store, label || scope?.label || '');
            return { ok: true, id: rec.id, packet: safeClone(rec.packet) };
        };

        const resummarizeSingleEpisode = async (chatKey, episodeId, cfg = MemoryEngine.CONFIG, label = '') => {
            const store = await loadChatStore(chatKey);
            const ep = store.episodesById.get(episodeId);
            if (!ep) throw new Error('대상 에피소드를 찾을 수 없습니다.');
            if (ep.locked) throw new Error('잠긴 에피소드는 다시 묶을 수 없습니다. 먼저 잠금을 해제하세요.');
            const batch = (ep.turnIds || []).map(id => store.recordsById.get(id)).filter(Boolean);
            if (!batch.length) throw new Error('에피소드 원본 턴을 찾을 수 없습니다.');
            const profile = resolveSyncLlmProfile(cfg);
            if (!profile) throw new Error('AI 연결이 설정되지 않았습니다.');
            const prevEps = getActiveEpisodes(store).filter(e => e.id !== ep.id && Number(e.seq || 0) < Number(ep.seq || 0));
            const { sys, user } = buildEpisodeResumMessages(batch, prevEps, cfg);
            const out = await LLMProvider.call(cfg, sys, user, {
                profile,
                forceNonStreaming: true,
                maxTokens: 900,
                domain: 'db_sync',
                governorApproved: true,
                reason: 'db-sync-l1-resum',
                label: 'DB-Sync L1 Resummarize'
            });
            if (out?.skipped) throw new Error(`요약 건너뜀: ${out.reason || 'skipped'}`);
            const parsed = parseFlatPacket(out?.content || '', { source: 'llm', allowBare: true });
            if (!hasValidPacket(parsed)) throw new Error('Episode packet parse failed');
            ep.packet = parsed;
            ep.timeRange = computeEpisodeTimeRange(batch);
            ep.updatedAt = Date.now();
            store.episodesDirty = true;
            await saveChatStore(store, label);
            return { ok: true, id: ep.id, packet: safeClone(ep.packet) };
        };

        const exportChatBackup = async (options = {}) => {
            const { store, rawScopeId } = await resolveStoreForOptions(options);
            const activeIds = new Set([...store.manifest.inheritedIds, ...store.manifest.activeChain]);
            const records = getActiveRecords(store);
            if (options.includeDormant) {
                for (const rec of store.recordsById.values()) if (!activeIds.has(rec.id)) records.push(rec);
            }
            const episodes = options.includeDormant ? [...store.episodesById.values()] : getActiveEpisodes(store);
            const vectors = {};
            const episodeVectors = {};
            if (options.includeVectors !== false) {
                for (const r of records) if (store.vectorsById.has(r.id)) vectors[r.id] = store.vectorsById.get(r.id);
                for (const ep of episodes) if (store.episodeVectorsById.has(ep.id)) episodeVectors[ep.id] = store.episodeVectorsById.get(ep.id);
            }
            return {
                schema: 'libra.mem.backup.v1',
                exportedAt: new Date().toISOString(),
                sourceChatKey: store.chatKey,
                sourceScopeId: rawScopeId,
                storyClockSeed: store.manifest.storyClock || store.manifest.storyClockSeed || null,
                records,
                vectors,
                episodes,
                episodeVectors
            };
        };

        const importChatBackup = async (rawInput, mode = 'migrate', options = {}) => {
            const payload = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
            if (!payload || !Array.isArray(payload.records)) throw new Error('Invalid DB memory backup payload');
            const { store } = await resolveStoreForOptions(options);
            const m = store.manifest;
            const now = Date.now();
            const isMig = mode !== 'restore';
            if (payload.storyClockSeed && (isMig || !m.storyClockSeed)) {
                m.storyClockSeed = safeClone(payload.storyClockSeed);
                store.manifestDirty = true;
            }
            const vecs = payload.vectors && typeof payload.vectors === 'object' ? payload.vectors : {};
            const epVecs = payload.episodeVectors && typeof payload.episodeVectors === 'object' ? payload.episodeVectors : {};
            let imported = 0;
            let importedEpisodes = 0;
            for (const r of payload.records) {
                if (!r?.id) continue;
                const rec = {
                    ...safeClone(r),
                    favorite: Boolean(r.favorite),
                    locked: Boolean(r.locked),
                    muted: isMig ? false : Boolean(r.muted),
                    origin: isMig ? 'inherited' : (r.origin || 'live'),
                    updatedAt: now
                };
                store.recordsById.set(rec.id, rec);
                if (rec.origin === 'inherited' && !m.inheritedIds.includes(rec.id)) m.inheritedIds.push(rec.id);
                if (vecs[r.id]?.q8) store.vectorsById.set(rec.id, safeClone(vecs[r.id]));
                markRecordDirty(store, rec.id, Boolean(vecs[r.id]?.q8));
                imported += 1;
            }
            if (Array.isArray(payload.episodes)) {
                let maxSeq = Number(m.nextEpisodeSeq || 1);
                for (const epRaw of payload.episodes) {
                    if (!epRaw?.id) continue;
                    const ep = {
                        ...safeClone(epRaw),
                        favorite: Boolean(epRaw.favorite),
                        locked: Boolean(epRaw.locked),
                        muted: isMig ? false : Boolean(epRaw.muted),
                        origin: isMig ? 'inherited' : (epRaw.origin || 'live'),
                        updatedAt: now
                    };
                    store.episodesById.set(ep.id, ep);
                    store.episodesDirty = true;
                    if (epVecs[epRaw.id]?.q8) {
                        store.episodeVectorsById.set(ep.id, safeClone(epVecs[epRaw.id]));
                        store.epVecDirty = true;
                    }
                    if (Number(ep.seq || 0) >= maxSeq) maxSeq = Number(ep.seq) + 1;
                    importedEpisodes += 1;
                }
                m.nextEpisodeSeq = maxSeq;
                store.manifestDirty = true;
            }
            const curScope = options?.chat
                ? { chatKey: store.chatKey, chat: options.chat, label: options.label || '' }
                : await resolveCurrentChatScope(false).catch(() => null);
            if (curScope?.chat && curScope.chatKey === store.chatKey) {
                await syncLiveChat(store, curScope.chat, curScope.label || '', options);
            } else {
                reduceContinuityState(store, { scopeId: store.rawScopeId || store.chatKey });
                await saveChatStore(store);
            }
            return {
                ok: true,
                imported,
                importedRecords: imported,
                importedEpisodes,
                mode: isMig ? 'migrate' : 'restore',
                chatKey: store.chatKey,
                scopeId: store.rawScopeId || store.chatKey
            };
        };

        const listArayaChats = async () => {
            const st = storage();
            if (!st) return { ok: false, detected: false, chats: [], totalCount: 0, inheritedCount: 0, pendingCount: 0, hasArayaCfg: false };
            const [arayaReg, libraReg, arayaCfg] = await Promise.all([
                readJson(st, ARAYA_CHATS_KEY).then(r => (r && typeof r === 'object' ? r : {})),
                readJson(st, CHATS_KEY).then(r => (r && typeof r === 'object' ? r : {})),
                readJson(st, ARAYA_CFG_KEY)
            ]);
            const keys = Object.keys(arayaReg);
            const chats = await Promise.all(keys.map(async (key) => {
                const meta = arayaReg[key] || {};
                const libraMan = await readJson(st, manifestKey(key));
                const inheritedMeta = libraMan?.arayaInherited || null;
                const hasLibraEntry = Boolean(libraReg[key] || (libraMan && Array.isArray(libraMan.chunkIds) && (libraMan.totalRecords || 0) > 0));
                return {
                    chatKey: key,
                    label: String(meta.label || key),
                    updatedAt: Number(meta.updatedAt || 0),
                    activeCount: Number(meta.activeCount || 0),
                    dormantCount: Number(meta.dormantCount || 0),
                    inherited: Boolean(inheritedMeta),
                    inheritedAt: Number(inheritedMeta?.inheritedAt || 0),
                    hasLibraEntry
                };
            }));
            const inheritedCount = chats.filter(c => c.inherited).length;
            return {
                ok: true,
                detected: chats.length > 0,
                chats,
                totalCount: chats.length,
                inheritedCount,
                pendingCount: chats.length - inheritedCount,
                hasArayaCfg: Boolean(arayaCfg && typeof arayaCfg === 'object')
            };
        };

        const takeoverArayaChat = async (arayaChatKey, options = {}) => {
            const sourceKey = String(arayaChatKey || '').trim();
            if (!sourceKey) return { ok: false, reason: 'missing_araya_chat_key' };
            const targetKey = String(options?.targetChatKey || sourceKey).trim() || sourceKey;
            const rawScopeId = String(options?.rawScopeId || targetKey).trim() || targetKey;
            const arayaData = await readArayaChatStore(sourceKey);
            if (!arayaData) return { ok: false, reason: 'araya_chat_not_found', arayaChatKey: sourceKey };

            const store = await loadChatStore(targetKey, rawScopeId, { skipArayaAutoTakeover: true });
            const overwrite = options?.overwrite === true;
            if (!overwrite && store.manifest.arayaInherited?.sourceChatKey === sourceKey && store.recordsById.size > 0) {
                return {
                    ok: true,
                    skipped: true,
                    reason: 'already_inherited',
                    chatKey: targetKey,
                    sourceChatKey: sourceKey,
                    turns: store.recordsById.size,
                    episodes: store.episodesById.size,
                    vectors: store.vectorsById.size
                };
            }

            applyArayaDataToStore(store, arayaData, { overwrite });
            await saveChatStore(store, options?.label || arayaData.label || targetKey);
            return {
                ok: true,
                skipped: false,
                chatKey: targetKey,
                sourceChatKey: sourceKey,
                turns: store.recordsById.size,
                episodes: store.episodesById.size,
                vectors: store.vectorsById.size,
                episodeVectors: store.episodeVectorsById.size,
                continuityStatus: store.continuityState?.status || 'empty'
            };
        };

        const importArayaEmbeddingConfig = async (options = {}) => {
            const onlyIfEmpty = options?.onlyIfEmpty !== false;
            const st = storage();
            if (!st) return { ok: false, imported: false, reason: 'storage_unavailable' };
            const arayaCfg = await readJson(st, ARAYA_CFG_KEY);
            if (!arayaCfg || !arayaCfg.embeddingEnabled || !String(arayaCfg.embeddingKey || '').trim()) {
                return { ok: false, imported: false, reason: 'no_araya_embed_cfg' };
            }
            MemoryEngine.CONFIG.embed = MemoryEngine.CONFIG.embed || { provider: 'openai', url: '', key: '', model: 'text-embedding-3-small', timeout: 30000 };
            if (onlyIfEmpty && String(MemoryEngine.CONFIG.embed.key || '').trim()) {
                return { ok: true, imported: false, reason: 'libra_embed_already_configured' };
            }
            MemoryEngine.CONFIG.embed.provider = String(arayaCfg.embeddingProvider || 'openai').trim() || 'openai';
            MemoryEngine.CONFIG.embed.url = String(arayaCfg.embeddingUrl || '').trim();
            MemoryEngine.CONFIG.embed.key = String(arayaCfg.embeddingKey || '').trim();
            MemoryEngine.CONFIG.embed.model = String(arayaCfg.embeddingModel || 'text-embedding-3-small').trim();
            MemoryEngine.CONFIG.embed.timeout = Math.max(1000, Number(arayaCfg.embeddingTimeoutMs || 30000));
            return {
                ok: true,
                imported: true,
                provider: MemoryEngine.CONFIG.embed.provider,
                model: MemoryEngine.CONFIG.embed.model
            };
        };

        const takeoverAllArayaChats = async (options = {}) => {
            const st = storage();
            if (!st) return { ok: false, totalChats: 0, inheritedChats: 0, skippedChats: 0, failedChats: 0, totalTurns: 0, totalEpisodes: 0, totalVectors: 0, results: [] };
            const arayaReg = (await readJson(st, ARAYA_CHATS_KEY)) || {};
            const keys = Object.keys(arayaReg);
            const results = [];
            let inheritedChats = 0;
            let skippedChats = 0;
            let failedChats = 0;
            let totalTurns = 0;
            let totalEpisodes = 0;
            let totalVectors = 0;
            for (const key of keys) {
                const res = await takeoverArayaChat(key, { overwrite: options?.overwrite === true }).catch(err => ({ ok: false, arayaChatKey: key, error: String(err?.message || err) }));
                results.push(res);
                if (!res?.ok) {
                    failedChats += 1;
                    continue;
                }
                if (res.skipped) skippedChats += 1;
                else inheritedChats += 1;
                totalTurns += Number(res.turns || 0);
                totalEpisodes += Number(res.episodes || 0);
                totalVectors += Number(res.vectors || 0);
            }
            let embedImport = null;
            if (options?.importEmbeddingConfigIfEmpty === true) {
                embedImport = await importArayaEmbeddingConfig({ onlyIfEmpty: true }).catch(() => null);
            }
            return {
                ok: failedChats === 0,
                totalChats: keys.length,
                inheritedChats,
                skippedChats,
                failedChats,
                totalTurns,
                totalEpisodes,
                totalVectors,
                embedImport,
                results
            };
        };

        const getArayaTakeoverStatus = async (options = {}) => {
            const list = await listArayaChats();
            let current = null;
            if (options?.chat || options?.scopeId || options?.chatId) {
                const resolved = await resolveStoreForOptions(options).catch(() => null);
                if (resolved?.store) {
                    current = resolved.store.manifest?.arayaInherited || null;
                }
            }
            return { ...list, current };
        };

        const reanalyzeBatch = async (options = {}) => {
            const scope = await resolveCurrentChatScope(false);
            if (!scope?.chat) return { ok: false, reason: 'no_active_chat', updated: 0 };
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            await syncLiveChat(store, scope.chat, scope.label, { scope, char: scope.char });
            const active = getActiveRecords(store).filter(r => r.origin === 'live' && !r.muted && !r.locked);
            const recentCount = Number(options?.recentCount || 0);
            const targets = recentCount > 0 ? active.slice(-recentCount) : active;
            const cfg = options?.cfg || CORE_CONFIG;
            let updated = 0;
            for (const rec of targets) {
                const idx = active.indexOf(rec);
                const prevRec = idx > 0 ? active[idx - 1] : null;
                try {
                    await analyzeTurnWithLlm(scope, store, rec, prevRec, cfg);
                    if (hasValidPacket(rec.packet)) updated += 1;
                } catch (_) {
                    break;
                }
            }
            await saveChatStore(store, scope.label);
            return { ok: true, updated, total: targets.length };
        };

        const resummarizePendingEpisodes = async (options = {}) => {
            const scope = await resolveCurrentChatScope(false);
            if (!scope?.chat) return { ok: false, reason: 'no_active_chat', created: 0 };
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            const active = getActiveRecords(store).filter(r => r.origin === 'live' && !r.muted);
            const cfg = options?.cfg || CORE_CONFIG;
            const interval = Math.max(2, Number(options?.episodeIntervalTurns || cfg?.memory?.episodeIntervalTurns || 16));
            const excl = Math.max(0, Number(options?.excludeRecentTurns ?? cfg?.memory?.episodeExcludeRecent ?? 4));
            let created = 0;
            while (true) {
                const covered = new Set(getActiveEpisodes(store).flatMap(e => e.turnIds || []));
                const eligible = active.slice(0, Math.max(0, active.length - excl)).filter(r => !covered.has(r.id) && hasValidPacket(r.packet));
                if (eligible.length < interval) break;
                const ep = await generateEpisodeForTurns(store, eligible.slice(0, interval), getActiveEpisodes(store), cfg, scope.label).catch(() => null);
                if (!ep) break;
                created += 1;
            }
            return { ok: true, created };
        };

        const clearEmbeddingCache = async (options = {}) => {
            const { store, rawScopeId } = await resolveStoreForOptions(options);
            for (const cid of (store.manifest.chunkIds || [])) store.dirtyVecChunks.add(cid);
            const cleared = store.vectorsById.size + store.episodeVectorsById.size;
            store.vectorsById.clear();
            store.episodeVectorsById.clear();
            vectorMemo.clear();
            store.manifestDirty = true;
            store.epVecDirty = true;
            await saveChatStore(store, rawScopeId);
            return { ok: true, cleared };
        };

        const getRegexState = async (options = {}) => {
            const scope = await resolveCurrentChatScope(Boolean(options?.force));
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            const reg = await collectRegexEntries(scope, store, CORE_CONFIG, Boolean(options?.force));
            return {
                chatKey: store.chatKey,
                chatUpload: reg.chatUpload,
                charSrc: reg.charSrc,
                charList: reg.charList,
                modList: reg.modList,
                off: Array.isArray(store.manifest.regexOff) ? store.manifest.regexOff.slice() : [],
                useCharRegex: CORE_CONFIG.memory.useCharRegex !== false,
                useModuleRegex: CORE_CONFIG.memory.useModuleRegex !== false
            };
        };

        const toggleRegex = async (key) => {
            const k = String(key || '').trim();
            if (!k) return { ok: false };
            const scope = await resolveCurrentChatScope(false);
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            const off = Array.isArray(store.manifest.regexOff) ? store.manifest.regexOff.slice() : [];
            const idx = off.indexOf(k);
            if (idx >= 0) off.splice(idx, 1);
            else off.push(k);
            store.manifest.regexOff = off;
            store.manifestDirty = true;
            cbsCache.clear();
            if (scope.chat) await syncLiveChat(store, scope.chat, scope.label, { scope, char: scope.char });
            else await saveChatStore(store, scope.label);
            return { ok: true, off, enabled: idx >= 0 };
        };

        const setChatRegex = async (rawList = []) => {
            const list = Array.isArray(rawList) ? rawList.map(normalizeRegexEntry).filter(Boolean) : [];
            const scope = await resolveCurrentChatScope(false);
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            store.manifest.chatRegex = list;
            store.manifestDirty = true;
            cbsCache.clear();
            if (scope.chat) await syncLiveChat(store, scope.chat, scope.label, { scope, char: scope.char });
            else await saveChatStore(store, scope.label);
            return { ok: true, count: list.length };
        };

        const clearChatRegex = async () => setChatRegex([]);

        const refreshModuleRegex = async () => {
            const scope = await resolveCurrentChatScope(true);
            const store = await loadChatStore(scope.chatKey, scope.rawScopeId);
            const list = await loadModuleRegex(scope.chatKey, scope.char, scope.chat, true);
            return { ok: true, count: list.length };
        };

        const cleanup = () => {
            chatsCache.clear();
            storeLoadPromises.clear();
            arayaCheckedKeys.clear();
            charCache.clear();
            chatOwner.clear();
            vectorMemo.clear();
            cbsCache.clear();
            moduleRegexCache.clear();
            cutByChat.clear();
            cutWritten.clear();
            cutMode = null;
            cachedLocalVecStorage = null;
            localVecStorageResolved = false;
        };

        const selfCheck = async () => {
            const st = storage();
            const parsed = parseFlatPacket('S: Test packet.\nLOC: Clocktower | CAST: Eris\nE: Eris.Mood | focused', { source: 'llm', allowBare: true });
            const vec = quantizeVector([0.5, -0.5, 0.25, 0]);
            const restored = dequantizeVector(vec);
            return {
                ok: Boolean(st && hasValidPacket(parsed) && restored && restored.length === 4),
                api: 'LIBRA.DbMemoryEngine',
                storageAvailable: !!st,
                packetParserOk: hasValidPacket(parsed),
                int8QuantOk: Boolean(restored && restored.length === 4),
                cachedStores: chatsCache.size
            };
        };

        return {
            AXES,
            fnv1a64,
            msgIdOf,
            extractMessageRole,
            extractMessageText,
            cleanSourceText,
            sameTurnUnderCurrentFilter,
            isOocMessage,
            isOocResponseContent,
            parseOocRequest,
            trimChatForInFlightReroll,
            extractLiveTurns,
            makeChatKey,
            resolveCurrentChatScope,
            quantizeVector,
            dequantizeVector,
            cosineSimilarity,
            embeddingProfileKey,
            emptyPacket,
            hasValidPacket,
            parseFlatPacket,
            formatFlatPacket,
            analyzeEmotionLite,
            computeStoryTimeline,
            computeEpisodeTimeRange,
            buildEntityAliasIndex,
            buildMemoryLifecycle,
            loadChatStore,
            saveChatStore,
            inheritBranchMemory,
            migrateLegacyLoreMemoriesOnce,
            pruneDormantInStore,
            getActiveRecords,
            getActiveEpisodes,
            syncLiveChat,
            syncCurrentChat,
            analyzeTurnWithLlm,
            generateEpisodeForTurns,
            embedRecords,
            buildRecallContext,
            getEvidenceBundle,
            buildCoreMemorySnapshot: async (options = {}) => {
                const { store } = await resolveStoreForOptions(options);
                return buildCoreMemorySnapshotFromStore(store, options);
            },
            buildCoreMemorySnapshotSync: (options = {}) => {
                const ck = makeChatKey(options?.char || null, options?.chat || null, 0, 0, options?.scopeId || options?.chatId || 'global');
                const store = chatsCache.get(ck);
                return store ? buildCoreMemorySnapshotFromStore(store, options) : { memoryLayerMode: 'db-sync', memoryEntries: [], archivedEntries: [], directCount: 0, previousCount: 0 };
            },
            getDirectEntries: async (options = {}) => (await getEvidenceBundle(options)).directEntries,
            getPreviousEntries: async (options = {}) => (await getEvidenceBundle(options)).previousEntries,
            saveManualPacket,
            getViewerSnapshot,
            toggleRecordFlag,
            deleteMemoryItem,
            reanalyzeSingleTurn,
            resummarizeSingleEpisode,
            exportChatBackup,
            importChatBackup,
            getSyncStatus: async (options = {}) => {
                const { store } = await resolveStoreForOptions(options);
                const active = getActiveRecords(store);
                const eps = getActiveEpisodes(store);
                const continuity = projectLiveStateForResponse(store, { scopeId: store.rawScopeId || store.chatKey });
                return {
                    chatKey: store.chatKey,
                    totalTurns: active.filter(r => r.origin === 'live').length,
                    summarizedTurns: active.filter(r => hasValidPacket(r.packet)).length,
                    missingL0: active.filter(r => r.origin === 'live' && !r.muted && !hasValidPacket(r.packet)).length,
                    episodes: eps.length,
                    vectors: store.vectorsById.size,
                    orchestratedTurns: (store.manifest.orchestratedTurnIds || []).length,
                    arayaInherited: Boolean(store.manifest.arayaInherited),
                    arayaSourceKey: store.manifest.arayaInherited?.sourceChatKey || '',
                    continuityStatus: continuity?.status || 'empty',
                    continuityReviewedTurn: Number(continuity?.reviewedThroughTurn || 0),
                    continuityChangedTurn: Number(continuity?.changedThroughTurn || 0),
                    cutter: store.manifest.cutter ? safeClone(store.manifest.cutter) : { cutIndex: -1, removedIds: [], omittedCount: 0 },
                    storyClock: store.manifest.storyClock ? { display: store.manifest.storyClock.display || '', weekday: store.manifest.storyClock.weekday || '' } : null
                };
            },
            evaluateContextCut,
            filterCutMessages,
            syncCutVar,
            resetContextCut,
            estimateCutterTokens,
            buildInlinePacketGuide,
            reconcileFooterContractMessages,
            sanitizeOutgoingMessages,
            evalLightCbs,
            runRegexScripts,
            regexKey,
            parseCalendarSpec,
            reanalyzeBatch,
            resummarizePendingEpisodes,
            clearEmbeddingCache,
            getRegexState,
            toggleRegex,
            setChatRegex,
            clearChatRegex,
            refreshModuleRegex,
            isVectorProfileMatch,
            listArayaChats,
            takeoverArayaChat,
            takeoverAllArayaChats,
            importArayaEmbeddingConfig,
            getArayaTakeoverStatus,
            reduceContinuityState,
            projectLiveStateForResponse,
            addStateCorrection,
            stateSemanticEqual,
            formatContinuityStateForPrompt,
            resolveStoreForOptions,
            selfCheck,
            cleanup
        };
    })();

    // ══════════════════════════════════════════════════════════════
    // [CORE] Request payload helpers
    // ══════════════════════════════════════════════════════════════

    const normalizeRequestMessages = (messages = []) => {
        const source = Array.isArray(messages) ? messages : [];
        const sanitizeText = (raw) => Utils.stripGigaTransArtifacts(String(raw || '')).trim();
        const normalizeMultimodalPart = (part) => {
            if (typeof part === 'string') return sanitizeText(part);
            if (!part || typeof part !== 'object') return part;
            const cloned = { ...part };
            if (typeof cloned.text === 'string') cloned.text = sanitizeText(cloned.text);
            else if (typeof cloned.content === 'string') cloned.content = sanitizeText(cloned.content);
            else if (typeof cloned.value === 'string') cloned.value = sanitizeText(cloned.value);
            return cloned;
        };
        return source.map((msg) => {
            if (!msg || typeof msg !== 'object') return null;
            const rawRole = String(
                msg.role
                || msg.author
                || msg.sender
                || msg.type
                || (msg.is_user ? 'user' : '')
                || ''
            ).trim().toLowerCase();
            let role = rawRole;
            if (role === 'assistant' || role === 'model' || role === 'ai' || role === 'bot') role = 'assistant';
            else if (role === 'human' || role === 'input' || role === 'prompt') role = 'user';
            else if (role === 'system' || role === 'developer') role = rawRole;
            else if (msg.is_user) role = 'user';
            if (!role) return null;
            let content = msg.content;
            if (Array.isArray(content)) {
                const preservedParts = content
                    .map(normalizeMultimodalPart)
                    .filter(part => part !== null && part !== undefined && part !== '');
                return { ...msg, role, content: preservedParts };
            }
            if (content && typeof content === 'object') {
                return { ...msg, role, content: normalizeMultimodalPart(content) };
            }
            if (content == null || content === '') {
                content = String(msg.text || msg.message || msg.prompt || '').trim();
            }
            content = sanitizeText(content);
            return { ...msg, role, content: String(content || '') };
        }).filter(Boolean);
    };
    const extractRequestMessageContainer = (payload) => {
        if (Array.isArray(payload)) {
            return { kind: 'array', original: payload, messages: payload };
        }
        if (payload && typeof payload === 'object') {
            if (Array.isArray(payload.messages)) return { kind: 'object', original: payload, messages: payload.messages, key: 'messages' };
            if (Array.isArray(payload.input)) return { kind: 'object', original: payload, messages: payload.input, key: 'input' };
            if (Array.isArray(payload.conversation)) return { kind: 'object', original: payload, messages: payload.conversation, key: 'conversation' };
        }
        return { kind: 'unknown', original: payload, messages: [] };
    };
    const rebuildRequestPayload = (container, nextMessages) => {
        if (!container || container.kind === 'unknown') return nextMessages;
        if (container.kind === 'array') return nextMessages;
        const key = container.key || 'messages';
        return {
            ...(container.original || {}),
            [key]: nextMessages
        };
    };

    // ══════════════════════════════════════════════════════════════
    // [CORE] Memory Sync Orchestrator (zero-capture background sync → extension dispatch)
    // ══════════════════════════════════════════════════════════════
    const MemorySync = (() => {
        const inFlight = new Map();
        const pending = new Map();
        const debounceTimers = new Map();
        const backoff = new Map();
        let cancelled = false;

        const isLlmReady = () => LLMProvider.isConfigured(CORE_CONFIG, 'aux') || LLMProvider.isConfigured(CORE_CONFIG, 'primary');

        // A branched/copied chat inherits memory inside the engine; extensions get one persisted
        // notification so their scoped storage can be cloned exactly once (never on later reloads).
        const notifyBranchIfNew = async (store, scope) => {
            const src = store?.manifest?.branchedFrom;
            if (!src?.chatKey || store.manifest.extBranchNotified === src.chatKey) return false;
            store.manifest.extBranchNotified = src.chatKey;
            store.manifestDirty = true;
            let sourceScopeId = String(src.rawScopeId || '');
            if (!sourceScopeId) {
                const srcStore = await LibraDbMemoryEngine.loadChatStore(src.chatKey).catch(() => null);
                sourceScopeId = String(srcStore?.manifest?.rawScopeId || srcStore?.rawScopeId || src.chatKey);
            }
            await ExtensionKernel.broadcastLifecycle('chat-branched', {
                sourceScopeId,
                scopeId: String(scope?.rawScopeId || store.rawScopeId || store.chatKey),
                sourceChatKey: src.chatKey,
                chatKey: store.chatKey
            }).catch(() => 0);
            return true;
        };

        const notifyTurnRevertedIfNeeded = async (store, scope, syncResult = null) => {
            if (!syncResult?.reverted || !store) return false;
            const scopeId = String(scope?.rawScopeId || store.rawScopeId || store.chatKey || 'global');
            await ExtensionKernel.broadcastLifecycle('turn-reverted', {
                scopeId,
                chatKey: store.chatKey,
                revertedIds: Array.isArray(syncResult.revertedIds) ? syncResult.revertedIds.slice() : [],
                prevLength: Number(syncResult.prevChainLength || 0),
                nextLength: Number(syncResult.nextChainLength || 0)
            }).catch(() => 0);
            return true;
        };

        const run = async (options = {}) => {
            if (cancelled) return { ok: false, skipped: true, reason: 'unloaded' };
            const scope = await LibraDbMemoryEngine.resolveCurrentChatScope(true);
            const chatKey = scope.chatKey;
            if (!scope.chat) return { ok: true, skipped: true, reason: 'no_active_chat' };
            if (inFlight.has(chatKey)) {
                pending.set(chatKey, options);
                return inFlight.get(chatKey);
            }
            const job = (async () => {
                const cfg = CORE_CONFIG;
                const mem = cfg.memory;
                const forceAll = options?.forceAll === true;
                if (forceAll) backoff.delete(chatKey);
                const bo = backoff.get(chatKey) || { failStreak: 0, pausedUntil: 0, lastError: '' };
                if (!forceAll && bo.pausedUntil > Date.now()) {
                    return { ok: true, skipped: true, reason: 'backoff_active', pausedUntil: bo.pausedUntil };
                }
                const lore = MemoryEngine.getLorebook(scope.char, scope.chat) || [];
                const store = await LibraDbMemoryEngine.loadChatStore(chatKey, scope.rawScopeId);
                const syncRes = await LibraDbMemoryEngine.syncLiveChat(store, scope.chat, scope.label, { lore, scope, char: scope.char });
                await notifyBranchIfNew(store, scope);
                await notifyTurnRevertedIfNeeded(store, scope, syncRes);

                const activeLive = LibraDbMemoryEngine.getActiveRecords(store).filter(r => r.origin === 'live' && !r.muted);
                MemoryEngine.setTurn(syncRes?.reverted ? activeLive.length : Math.max(MemoryEngine.getCurrentTurn(), activeLive.length));

                // L0: per-turn memory packets
                let summarizedL0 = 0;
                if (mem.autoSummarize && isLlmReady()) {
                    const missing = activeLive.filter(r => !LibraDbMemoryEngine.hasValidPacket(r.packet));
                    const maxL0 = forceAll ? missing.length : Math.min(missing.length, Math.max(1, Number(options?.maxTurns || mem.maxTurnsPerSync || 3)));
                    const targets = missing.slice(-maxL0);
                    if (targets.length) ActivityLog.setStage(`기억 요약 ${targets.length}건 처리 중`);
                    for (const rec of targets) {
                        if (cancelled) break;
                        const idx = activeLive.indexOf(rec);
                        const prevRec = idx > 0 ? activeLive[idx - 1] : null;
                        try {
                            await LibraDbMemoryEngine.analyzeTurnWithLlm(scope, store, rec, prevRec, cfg);
                            if (LibraDbMemoryEngine.hasValidPacket(rec.packet)) summarizedL0 += 1;
                            bo.failStreak = 0;
                            bo.pausedUntil = 0;
                            bo.lastError = '';
                        } catch (err) {
                            bo.failStreak += 1;
                            bo.lastError = String(err?.message || err || 'l0_failed');
                            if (bo.failStreak >= 2) bo.pausedUntil = Date.now() + 180000;
                            backoff.set(chatKey, bo);
                            ActivityLog.fail(`기억 요약 실패: ${bo.lastError}`);
                            break;
                        }
                    }
                }

                // L1: episode consolidation
                let consolidatedEps = 0;
                if (mem.resumEnabled !== false && mem.autoSummarize && isLlmReady() && !cancelled && (bo.pausedUntil || 0) <= Date.now()) {
                    const intervalTurns = Math.max(2, Number(options?.episodeIntervalTurns || mem.episodeIntervalTurns || 16));
                    const exclRecent = Math.max(0, Number(options?.excludeRecentTurns ?? mem.episodeExcludeRecent ?? 4));
                    const covered = new Set(LibraDbMemoryEngine.getActiveEpisodes(store).flatMap(e => e.turnIds || []));
                    const eligible = activeLive.slice(0, Math.max(0, activeLive.length - exclRecent))
                        .filter(r => !covered.has(r.id) && LibraDbMemoryEngine.hasValidPacket(r.packet));
                    if (eligible.length >= intervalTurns) {
                        try {
                            const ep = await LibraDbMemoryEngine.generateEpisodeForTurns(store, eligible.slice(0, intervalTurns), LibraDbMemoryEngine.getActiveEpisodes(store), cfg, scope.label);
                            if (ep) consolidatedEps += 1;
                        } catch (_) {}
                    }
                }

                // Vectors backfill
                let embeddedCount = 0;
                const prof = LibraDbMemoryEngine.embeddingProfileKey(cfg);
                if (mem.autoEmbed && prof && !cancelled) {
                    const missVecs = LibraDbMemoryEngine.getActiveRecords(store)
                        .filter(r => !LibraDbMemoryEngine.isVectorProfileMatch(store.vectorsById.get(r.id), prof, cfg))
                        .slice(-16);
                    if (missVecs.length) {
                        try { embeddedCount = await LibraDbMemoryEngine.embedRecords(store, missVecs, cfg); } catch (_) {}
                    }
                }

                // Hand the confirmed memory to extensions (idempotent per extension via watermarks).
                const continuityState = LibraDbMemoryEngine.reduceContinuityState(store, { scopeId: scope.rawScopeId || chatKey });
                let dispatched = 0;
                if (!cancelled) {
                    dispatched = await ExtensionKernel.dispatchTurnsAnalyzed({
                        store,
                        scope,
                        turns: activeLive,
                        episodes: LibraDbMemoryEngine.getActiveEpisodes(store),
                        continuityState,
                        consolidatedEps
                    }).catch(() => 0);
                }
                await LibraDbMemoryEngine.saveChatStore(store, scope.label);
                const result = {
                    ok: true,
                    reason: String(options?.reason || 'sync'),
                    chatKey,
                    summarizedL0,
                    consolidatedEps,
                    embeddedCount,
                    dispatched,
                    activeTurns: activeLive.length,
                    at: Date.now()
                };
                MemoryState.lastSync = result;
                if (summarizedL0 || consolidatedEps || embeddedCount) {
                    ActivityLog.complete(`기억 동기화 완료 · 요약 ${summarizedL0} · 에피소드 ${consolidatedEps} · 벡터 ${embeddedCount}`);
                }
                return result;
            })();
            inFlight.set(chatKey, job);
            try {
                return await job;
            } finally {
                inFlight.delete(chatKey);
                const nextOpts = pending.get(chatKey);
                if (nextOpts !== undefined) {
                    pending.delete(chatKey);
                    if (!cancelled) Promise.resolve().then(() => run(nextOpts)).catch(() => {});
                }
            }
        };

        const schedule = (options = {}, delayMs = 80) => {
            if (cancelled) return;
            const key = String(options?.scopeId || options?.chatKey || 'active');
            const prev = debounceTimers.get(key);
            if (prev) clearTrackedTimeout(prev);
            const timer = trackTimeout(() => {
                debounceTimers.delete(key);
                if (!cancelled) void run(options).catch((err) => ActivityLog.fail(`기억 동기화 오류: ${err?.message || err}`));
            }, delayMs);
            debounceTimers.set(key, timer);
        };

        const cancelAll = () => {
            cancelled = true;
            debounceTimers.forEach(t => clearTrackedTimeout(t));
            debounceTimers.clear();
            pending.clear();
        };

        return Object.freeze({
            run,
            schedule,
            cancelAll,
            notifyBranchIfNew,
            notifyTurnRevertedIfNeeded,
            getBackoffState: (chatKey) => backoff.get(chatKey) || null
        });
    })();

    // Public long-term memory facade (GUI + extensions).
    const LongTermMemory = Object.freeze({
        resolveScope: (fresh = false) => LibraDbMemoryEngine.resolveCurrentChatScope(fresh),
        getStatus: async (options = {}) => {
            try {
                return { ok: true, ...(await LibraDbMemoryEngine.getSyncStatus(options)) };
            } catch (err) {
                return { ok: false, error: String(err?.message || err) };
            }
        },
        syncNow: (options = {}) => MemorySync.run({ reason: 'manual-sync', forceAll: true, ...options }),
        getViewerData: (options = {}) => LibraDbMemoryEngine.getViewerSnapshot(options),
        formatPacket: (pkt) => LibraDbMemoryEngine.formatFlatPacket(pkt),
        saveManualPacket: (chatKey, targetId, rawText, isEp = false, label = '') => LibraDbMemoryEngine.saveManualPacket(chatKey, targetId, rawText, isEp, label),
        toggleFlag: (chatKey, targetId, flag, isEp = false, label = '') => LibraDbMemoryEngine.toggleRecordFlag(chatKey, targetId, flag, isEp, label),
        deleteItem: (chatKey, targetId, isEp = false, label = '') => LibraDbMemoryEngine.deleteMemoryItem(chatKey, targetId, isEp, label),
        reanalyzeTurn: (chatKey, targetId, label = '') => LibraDbMemoryEngine.reanalyzeSingleTurn(chatKey, targetId, CORE_CONFIG, label),
        resummarizeEpisode: (chatKey, targetId, label = '') => LibraDbMemoryEngine.resummarizeSingleEpisode(chatKey, targetId, CORE_CONFIG, label),
        reanalyzeRecent: (recentCount = 5) => LibraDbMemoryEngine.reanalyzeBatch({ recentCount }),
        reanalyzeAll: () => LibraDbMemoryEngine.reanalyzeBatch({ recentCount: 0 }),
        resummarizeNow: (options = {}) => LibraDbMemoryEngine.resummarizePendingEpisodes(options),
        clearEmbeddingCache: (options = {}) => LibraDbMemoryEngine.clearEmbeddingCache(options),
        getRegexState: (options = {}) => LibraDbMemoryEngine.getRegexState(options),
        toggleRegex: (key) => LibraDbMemoryEngine.toggleRegex(key),
        setChatRegex: (list) => LibraDbMemoryEngine.setChatRegex(list),
        clearChatRegex: () => LibraDbMemoryEngine.clearChatRegex(),
        refreshModuleRegex: () => LibraDbMemoryEngine.refreshModuleRegex(),
        pruneDormant: async () => {
            const scope = await LibraDbMemoryEngine.resolveCurrentChatScope(false);
            if (!scope?.chat) return 0;
            const store = await LibraDbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
            return LibraDbMemoryEngine.pruneDormantInStore(store, 0);
        },
        resetContextCut: async (options = {}) => {
            const { store, rawScopeId } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
            return LibraDbMemoryEngine.resetContextCut(store, rawScopeId);
        },
        exportBackup: async (options = {}) => {
            const data = await LibraDbMemoryEngine.exportChatBackup(options);
            if (options?.includeExtensions !== false) {
                const extDump = await ExtensionKernel.exportAllScopedData(data.sourceScopeId, { includeSettings: options?.includeExtensionSettings === true }).catch(() => ({ extensions: {} }));
                data.extensions = extDump?.extensions || {};
            }
            return data;
        },
        importBackup: async (backup, mode = 'migrate', options = {}) => {
            const payload = typeof backup === 'string' ? JSON.parse(backup) : backup;
            const res = await LibraDbMemoryEngine.importChatBackup(payload, mode, options);
            if (options?.includeExtensions !== false && payload?.extensions && typeof payload.extensions === 'object' && Object.keys(payload.extensions).length > 0) {
                const extRes = await ExtensionKernel.importAllScopedData(res.scopeId, payload.extensions, res.mode, { applySettings: options?.applySettings === true }).catch((err) => ({ ok: false, error: String(err?.message || err), restoredExtensions: 0, restoredKeys: 0, skipped: [] }));
                res.extensions = extRes;
            }
            return res;
        },
        exportGlobalBackup: (options = {}) => ExtensionKernel.exportGlobalBackup(options),
        importGlobalBackup: (backup, options = {}) => ExtensionKernel.importGlobalBackup(backup, options),
        getArayaStatus: (options = {}) => LibraDbMemoryEngine.getArayaTakeoverStatus?.(options),
        takeoverAllAraya: async (options = {}) => {
            const res = await LibraDbMemoryEngine.takeoverAllArayaChats?.(options);
            // The engine may adopt ARAYA's embedding settings in memory; make that survive a reload.
            if (res?.embedImport?.imported) await ConfigStore.save();
            return res;
        }
    });


    // ══════════════════════════════════════════════════════════════
    // [CORE] Extension Kernel v3
    //   - in-realm extensions:   ExtensionKernel.define(manifest, factory)           (tests, same-sandbox loads)
    //   - independent plugins:   LibraLink IPC → ExtensionKernel.registerLink(...)   (RisuAI v3 isolated iframes)
    // Both kinds share one record model: capabilities, scoped storage, settings, prompt
    // contributions (archive/live tiers), per-turn watermarks, lifecycle events and apps.
    // ══════════════════════════════════════════════════════════════
    const toTransferable = (value) => {
        if (value === undefined) return null;
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (_) {
            return null;
        }
    };
    const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    const ExtensionKernel = (() => {
        const VALID_CAPABILITIES = new Set([
            'memory:read', 'memory:query', 'memory:annotate',
            'prompt:archive', 'prompt:live',
            'llm:aux', 'embedding',
            'storage:scoped',
            'ipc:send', 'ipc:receive',
            'ui:slot'
        ]);
        const CAPABILITY_LABELS = Object.freeze({
            'memory:read': '장기기억 읽기',
            'memory:query': '장기기억 검색',
            'memory:annotate': '턴 태그 기록',
            'prompt:archive': '고정 컨텍스트 주입',
            'prompt:live': '실시간 컨텍스트 주입',
            'llm:aux': 'AI 연결 사용',
            embedding: '임베딩 사용',
            'storage:scoped': '채팅별 저장소',
            'ipc:send': '확장 간 메시지 송신',
            'ipc:receive': '확장 간 메시지 수신',
            'ui:slot': '전용 화면'
        });
        const LINK_HOOKS = new Set(['contributePrompt', 'onTurnAnalyzed', 'onEpisodeConsolidated', 'onChatCopied', 'onChatBranched', 'onColdStart', 'onReanalyze', 'onTurnReverted', 'onSelfCheck', 'onSettingsChanged', 'selfCheck']);
        const BUCKET_RANK = { early: 0, normal: 1, late: 2 };
        const LEDGER_LIMIT = 16;
        const EXT_STORAGE_PREFIX = 'libra:ext:v2:';
        const LIFECYCLE_HOOKS = Object.freeze({
            'chat-copied': 'onChatCopied',
            'chat-branched': 'onChatBranched',
            'cold-start': 'onColdStart',
            reanalyze: 'onReanalyze',
            'turn-reverted': 'onTurnReverted',
            'self-check': 'onSelfCheck'
        });

        const records = new Map();
        const services = new Map();
        const settingsValues = new Map();
        const memoryTagCache = new Map();
        const ipcListenersByExt = new Map();
        const pendingStorageWrites = new Map();
        const inFlightStorageReads = new Map();
        const trackedStorageKeys = new Map();
        const activeAppOverlays = new Map();
        const changeListeners = new Set();
        let seqCounter = 0;
        let lifecycleLock = Promise.resolve();
        // In-flight extension AI calls (sdk.llm.call), keyed by their normalized prompt text. Only a request
        // that carries one of these prompts is an extension's own call (when a provider routes it through
        // RisuAI's request hooks) and must stay untouched. Every other request, such as the user's chat
        // arriving while an extension's background AI pass is running, is processed normally.
        const extensionCallPrompts = new Map();
        const promptKeyOf = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
        const trackExtensionCall = (systemPrompt, userContent) => {
            const key = promptKeyOf(userContent) || promptKeyOf(systemPrompt);
            if (!key) return () => {};
            extensionCallPrompts.set(key, (extensionCallPrompts.get(key) || 0) + 1);
            return () => {
                const left = (extensionCallPrompts.get(key) || 0) - 1;
                if (left > 0) extensionCallPrompts.set(key, left);
                else extensionCallPrompts.delete(key);
            };
        };
        const requestMessageText = (msg) => {
            const content = msg?.content ?? msg?.text ?? msg?.data ?? '';
            if (typeof content === 'string') return content;
            if (Array.isArray(content)) return content.map(p => (typeof p === 'string' ? p : String(p?.text ?? p?.content ?? p?.value ?? ''))).join('\n');
            return String(content || '');
        };
        const isExtensionCallRequest = (messages = []) => {
            if (!extensionCallPrompts.size) return false;
            const list = Array.isArray(messages) ? messages : [];
            // The prompt sits at the tail; hosts may append a post-history instruction after it.
            return list.slice(-4).some(msg => extensionCallPrompts.has(promptKeyOf(requestMessageText(msg))));
        };
        const inFlightExtensionCalls = () => Array.from(extensionCallPrompts.values()).reduce((n, c) => n + c, 0);

        const notifyChange = (reason = 'change', extId = '') => {
            changeListeners.forEach((fn) => { try { fn({ reason, extId }); } catch (_) {} });
        };
        const withLifecycleLock = (fn) => {
            const run = lifecycleLock.catch(() => undefined).then(fn);
            lifecycleLock = run.catch(() => undefined);
            return run;
        };
        const getStorageBridge = () => {
            try { return getLibraApiBridge()?.pluginStorage || null; } catch { return null; }
        };
        const pushLedger = (rec, entry) => {
            if (!rec) return;
            rec.ledger.push({ at: Date.now(), ...entry });
            if (rec.ledger.length > LEDGER_LIMIT) rec.ledger.splice(0, rec.ledger.length - LEDGER_LIMIT);
        };

        // ── Manifest & settings schema ──
        const normalizeSettingsSchema = (raw = []) => {
            const list = Array.isArray(raw) ? raw : [];
            const out = [];
            const seen = new Set();
            for (const field of list) {
                const key = String(field?.key || '').trim();
                if (!key || seen.has(key)) continue;
                seen.add(key);
                const rawType = String(field?.type || 'string').trim().toLowerCase();
                const type = ['boolean', 'number', 'string', 'select', 'textarea'].includes(rawType) ? rawType : 'string';
                out.push({
                    key,
                    type,
                    label: String(field?.label || key).trim(),
                    description: String(field?.description || '').trim(),
                    section: String(field?.section || '').trim(),
                    defaultValue: field?.defaultValue ?? (type === 'boolean' ? false : type === 'number' ? 0 : ''),
                    options: Array.isArray(field?.options)
                        ? field.options.map(o => (typeof o === 'object' && o !== null
                            ? { value: String(o.value ?? ''), label: String(o.label ?? o.value ?? '') }
                            : { value: String(o), label: String(o) }))
                        : [],
                    min: Number.isFinite(Number(field?.min)) ? Number(field.min) : null,
                    max: Number.isFinite(Number(field?.max)) ? Number(field.max) : null,
                    step: Number.isFinite(Number(field?.step)) ? Number(field.step) : null,
                    placeholder: String(field?.placeholder || '').trim(),
                    wide: field?.wide === true,
                    hidden: field?.hidden === true
                });
            }
            return out;
        };
        const normalizeManifest = (raw = {}, extra = {}) => {
            const id = String(raw?.id || '').trim();
            if (!id) throw new LIBRAError('Extension manifest.id is required', 'INVALID_MANIFEST');
            const bucketRaw = String(raw?.order?.bucket || '').toLowerCase();
            const bucket = Object.prototype.hasOwnProperty.call(BUCKET_RANK, bucketRaw) ? bucketRaw : 'normal';
            const priority = Number.isFinite(Number(raw?.order?.priority)) ? Number(raw.order.priority) : 100;
            const caps = Array.isArray(raw?.capabilities)
                ? [...new Set(raw.capabilities.map(c => String(c || '').trim()).filter(c => VALID_CAPABILITIES.has(c)))]
                : [];
            const app = raw?.app && typeof raw.app === 'object' ? raw.app : null;
            return Object.freeze({
                id,
                name: String(raw?.name || id).trim(),
                version: String(raw?.version || '1.0.0').trim(),
                apiVersion: String(raw?.apiVersion || '3.0').trim(),
                description: String(raw?.description || '').trim(),
                author: String(raw?.author || '').trim(),
                homepage: String(raw?.homepage || '').trim(),
                pluginName: String(extra?.pluginName || raw?.pluginName || '').trim(),
                order: Object.freeze({ bucket, priority }),
                capabilities: Object.freeze(caps),
                allowedIpc: Object.freeze(Array.isArray(raw?.allowedIpc) ? raw.allowedIpc.map(s => String(s || '').trim()).filter(Boolean) : []),
                settings: Object.freeze(normalizeSettingsSchema(raw?.settings || raw?.argsSchema || [])),
                storage: Object.freeze({
                    scopeMode: String(raw?.storage?.scopeMode || 'per-chat'),
                    copyStrategy: String(raw?.storage?.copyStrategy || 'auto-clone'),
                    maxChats: Math.max(4, Number(raw?.storage?.maxChats || 24))
                }),
                app: app ? Object.freeze({
                    title: String(app.title || raw?.name || id).trim(),
                    subtitle: String(app.subtitle || '').trim(),
                    icon: String(app.icon || '🧩').trim(),
                    accent: String(app.accent || '#3b82f6').trim(),
                    order: Number.isFinite(Number(app.order)) ? Number(app.order) : 50
                }) : null,
                hooks: Object.freeze(Array.isArray(raw?.hooks) ? raw.hooks.map(String).filter(h => LINK_HOOKS.has(h)) : [])
            });
        };

        const coerceSettingValue = (field, value) => {
            if (value === undefined || value === null || value === '') {
                return field.type === 'string' || field.type === 'textarea' || field.type === 'select'
                    ? (value === '' ? '' : field.defaultValue)
                    : field.defaultValue;
            }
            if (field.type === 'boolean') {
                if (typeof value === 'boolean') return value;
                return value === 1 || value === '1' || String(value).toLowerCase() === 'true';
            }
            if (field.type === 'number') {
                let n = Number(value);
                if (!Number.isFinite(n)) return field.defaultValue;
                if (field.min !== null) n = Math.max(field.min, n);
                if (field.max !== null) n = Math.min(field.max, n);
                return n;
            }
            if (field.type === 'select' && field.options.length && !field.options.some(o => o.value === String(value))) {
                return field.defaultValue;
            }
            return String(value);
        };
        const settingsStorageKey = (extId) => `${EXT_SETTINGS_STORAGE_PREFIX}${extId}`;
        const loadSettingsValues = async (extId) => {
            const stored = await readStorageJson(settingsStorageKey(extId));
            settingsValues.set(extId, stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {});
        };
        const resolveSettings = (rec) => {
            if (!rec) return {};
            const stored = settingsValues.get(rec.manifest.id) || {};
            const out = {};
            for (const field of rec.manifest.settings) {
                out[field.key] = coerceSettingValue(field, Object.prototype.hasOwnProperty.call(stored, field.key) ? stored[field.key] : field.defaultValue);
            }
            for (const [k, v] of Object.entries(stored)) {
                if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = v;
            }
            return out;
        };
        const updateSettings = async (extId, patch = {}, options = {}) => {
            const rec = records.get(String(extId || '').trim());
            if (!rec) throw new LIBRAError(`Extension not found: ${extId}`, 'EXT_NOT_FOUND');
            const stored = { ...(settingsValues.get(rec.manifest.id) || {}) };
            for (const [k, v] of Object.entries(patch || {})) {
                const field = rec.manifest.settings.find(f => f.key === k);
                stored[k] = field ? coerceSettingValue(field, v) : toTransferable(v);
            }
            settingsValues.set(rec.manifest.id, stored);
            await writeStorageJson(settingsStorageKey(rec.manifest.id), stored);
            const values = resolveSettings(rec);
            if (options?.silent !== true) {
                await invokeHook(rec, 'onSettingsChanged', { values }, { timeoutMs: 3000 }).catch(() => undefined);
                notifyChange('settings', rec.manifest.id);
            }
            return values;
        };

        // ── Scoped storage (same key layout as v2, so existing extension data survives) ──
        const recordTrackedKey = (extId, scopeId, key) => {
            if (!trackedStorageKeys.has(extId)) trackedStorageKeys.set(extId, new Map());
            const byScope = trackedStorageKeys.get(extId);
            if (!byScope.has(scopeId)) byScope.set(scopeId, new Set());
            byScope.get(scopeId).add(key);
        };
        const flushStorageKey = async (fullKey, encoded) => {
            const st = getStorageBridge();
            if (!st || typeof st.setItem !== 'function') return false;
            try {
                if (encoded === null) await st.removeItem?.(fullKey);
                else await st.setItem(fullKey, encoded);
                return true;
            } catch {
                return false;
            }
        };
        const flushExtensionStorage = async (extId = null) => {
            const list = [];
            for (const [fullKey, rec] of pendingStorageWrites.entries()) {
                if (extId && rec.extId !== extId) continue;
                list.push([fullKey, rec]);
            }
            await Promise.all(list.map(async ([fullKey, rec]) => {
                clearTimeout(rec.timer);
                pendingStorageWrites.delete(fullKey);
                await flushStorageKey(fullKey, rec.encoded);
            }));
        };
        const createScopedStorageApi = (extId, capSet) => {
            const ensureCap = () => {
                if (!capSet.has('storage:scoped')) throw new LIBRAError(`Capability denied for ${extId}: storage:scoped`, 'CAPABILITY_DENIED');
            };
            const resolveScopeStr = (scope) => {
                if (typeof scope === 'string' && scope.trim()) return scope.trim();
                if (scope && typeof scope === 'object' && scope.scopeId) return String(scope.scopeId).trim();
                return resolveActiveCacheScopeKey() || 'global';
            };
            const keyFor = (scopeStr, key) => `${EXT_STORAGE_PREFIX}${extId}:${scopeStr}:${String(key || '').trim()}`;
            const getItem = async (key, scope = null) => {
                ensureCap();
                const s = resolveScopeStr(scope);
                const fk = keyFor(s, key);
                recordTrackedKey(extId, s, String(key || '').trim());
                if (pendingStorageWrites.has(fk)) {
                    const p = pendingStorageWrites.get(fk);
                    return p.encoded === null ? null : JSON.parse(p.encoded);
                }
                if (inFlightStorageReads.has(fk)) return inFlightStorageReads.get(fk);
                const readPromise = (async () => {
                    const st = getStorageBridge();
                    if (!st || typeof st.getItem !== 'function') return null;
                    const raw = await st.getItem(fk);
                    if (raw == null || raw === '') return null;
                    try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return raw; }
                })();
                inFlightStorageReads.set(fk, readPromise);
                try { return await readPromise; } finally { inFlightStorageReads.delete(fk); }
            };
            const setItem = async (key, value, scope = null, options = {}) => {
                ensureCap();
                const s = resolveScopeStr(scope);
                const k = String(key || '').trim();
                const fk = keyFor(s, k);
                recordTrackedKey(extId, s, k);
                const encoded = JSON.stringify(value ?? null);
                if (pendingStorageWrites.has(fk)) {
                    clearTimeout(pendingStorageWrites.get(fk).timer);
                    pendingStorageWrites.delete(fk);
                }
                if (options?.immediate === true) return flushStorageKey(fk, encoded);
                const timer = setTimeout(() => {
                    pendingStorageWrites.delete(fk);
                    void flushStorageKey(fk, encoded);
                }, 120);
                pendingStorageWrites.set(fk, { extId, encoded, timer });
                return true;
            };
            const removeItem = async (key, scope = null) => {
                ensureCap();
                const fk = keyFor(resolveScopeStr(scope), key);
                if (pendingStorageWrites.has(fk)) {
                    clearTimeout(pendingStorageWrites.get(fk).timer);
                    pendingStorageWrites.delete(fk);
                }
                return flushStorageKey(fk, null);
            };
            const listKeys = async (scope = null) => {
                ensureCap();
                const s = resolveScopeStr(scope);
                const out = new Set(trackedStorageKeys.get(extId)?.get(s) || []);
                const prefix = `${EXT_STORAGE_PREFIX}${extId}:${s}:`;
                for (const [fk, rec] of pendingStorageWrites.entries()) {
                    if (rec?.extId === extId && String(fk).startsWith(prefix)) {
                        if (rec.encoded === null) out.delete(String(fk).slice(prefix.length));
                        else out.add(String(fk).slice(prefix.length));
                    }
                }
                try {
                    const st = getStorageBridge();
                    const all = await st?.keys?.();
                    (Array.isArray(all) ? all : []).forEach((k) => {
                        if (String(k).startsWith(prefix)) out.add(String(k).slice(prefix.length));
                    });
                } catch {}
                return [...out].filter(Boolean);
            };
            const cloneScope = async (srcScope, dstScope) => {
                ensureCap();
                const src = resolveScopeStr(srcScope);
                const dst = resolveScopeStr(dstScope);
                if (!src || !dst || src === dst) return 0;
                const keys = await listKeys(src);
                if (!keys.length) return 0;
                let copied = 0;
                for (const k of keys) {
                    const val = await getItem(k, src);
                    if (val !== null && val !== undefined) {
                        await setItem(k, safeClone(val), dst, { immediate: true });
                        copied += 1;
                    }
                }
                return copied;
            };
            const exportScope = async (scope = null) => {
                if (!capSet.has('storage:scoped')) return {};
                const s = resolveScopeStr(scope);
                const out = {};
                for (const k of await listKeys(s)) {
                    const val = await getItem(k, s);
                    if (val !== null && val !== undefined) out[k] = safeClone(val);
                }
                return out;
            };
            const importScope = async (scope = null, entries = {}, mode = 'restore') => {
                if (!capSet.has('storage:scoped')) return 0;
                const s = resolveScopeStr(scope);
                const src = entries && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};
                if (mode === 'restore') {
                    for (const existingKey of await listKeys(s)) {
                        if (!Object.prototype.hasOwnProperty.call(src, existingKey)) {
                            await removeItem(existingKey, s);
                        }
                    }
                }
                let written = 0;
                for (const [k, v] of Object.entries(src)) {
                    if (!k || v === undefined) continue;
                    await setItem(k, safeClone(v), s, { immediate: true });
                    written += 1;
                }
                return written;
            };
            return { getItem, setItem, removeItem, cloneScope, exportScope, importScope, flush: () => flushExtensionStorage(extId) };
        };

        // ── Capability SDK (identical surface for in-realm and LibraLink extensions) ──
        const createCapabilitySdk = (rec) => {
            const { manifest, trackedUnloads } = rec;
            const capSet = new Set(manifest.capabilities);
            const extId = manifest.id;
            const requireCap = (cap) => {
                if (!capSet.has(cap)) throw new LIBRAError(`Capability denied for ${extId}: ${cap}`, 'CAPABILITY_DENIED');
            };
            const scopedStorage = createScopedStorageApi(extId, capSet);
            rec.scopedStorage = scopedStorage;
            const settingsApi = Object.freeze({
                getAll: () => resolveSettings(rec),
                get: (key) => resolveSettings(rec)[String(key)],
                set: async (key, value) => (await updateSettings(extId, { [String(key)]: value }))[String(key)],
                setMany: (patch = {}) => updateSettings(extId, patch),
                schema: () => manifest.settings.map(f => ({ ...f }))
            });
            const memory = {
                getScope: async () => {
                    const scope = await LibraDbMemoryEngine.resolveCurrentChatScope(false);
                    return { scopeId: scope.rawScopeId, chatKey: scope.chatKey, chatId: scope.chat?.id || '', label: scope.label, characterName: scope.char?.name || '' };
                },
                getSnapshot: async (options = {}) => {
                    requireCap('memory:read');
                    const { store, rawScopeId } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    return {
                        scopeId: rawScopeId,
                        chatKey: store.chatKey,
                        activeTurns: LibraDbMemoryEngine.getActiveRecords(store),
                        episodes: LibraDbMemoryEngine.getActiveEpisodes(store),
                        continuityState: LibraDbMemoryEngine.projectLiveStateForResponse(store, { scopeId: rawScopeId }),
                        storyClock: store.manifest?.storyClock || null,
                        aliases: store.manifest?.aliases || {},
                        lastSceneHead: store.manifest?.lastSceneHead || null
                    };
                },
                getTurns: async (options = {}) => {
                    requireCap('memory:read');
                    const { store } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    const since = Number(options?.sinceTurnIdx ?? -1);
                    const limit = Math.max(1, Number(options?.limit || 40));
                    return LibraDbMemoryEngine.getActiveRecords(store).filter(r => Number(r.turnIdx || 0) > since).slice(-limit);
                },
                getEpisodes: async (options = {}) => {
                    requireCap('memory:read');
                    const { store } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    let eps = LibraDbMemoryEngine.getActiveEpisodes(store);
                    if (options?.favoritesOnly) eps = eps.filter(e => e.favorite);
                    return eps.slice(-Math.max(1, Number(options?.limit || 16)));
                },
                search: async (options = {}) => {
                    requireCap('memory:query');
                    const { store } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    return LibraDbMemoryEngine.buildRecallContext(store, [], {
                        queryText: String(options?.query || ''),
                        focusText: String(options?.focus || options?.query || ''),
                        totalBudgetChars: Math.max(800, Number(options?.budgetChars || 2400))
                    });
                },
                setTurnTag: async (turnId, data, options = {}) => {
                    requireCap('memory:annotate');
                    const { store } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    const fullKey = `${store.chatKey}:${String(turnId)}`;
                    if (!memoryTagCache.has(fullKey)) memoryTagCache.set(fullKey, new Map());
                    memoryTagCache.get(fullKey).set(extId, safeClone(data));
                    return true;
                },
                getTurnTags: async (turnId, options = {}) => {
                    requireCap('memory:read');
                    const { store } = await LibraDbMemoryEngine.resolveStoreForOptions(options);
                    return safeClone(memoryTagCache.get(`${store.chatKey}:${String(turnId)}`)?.get(extId) || null);
                }
            };
            const llm = {
                call: async (systemPrompt, userContent, options = {}) => {
                    requireCap('llm:aux');
                    const opts = options && typeof options === 'object' ? options : {};
                    const untrack = trackExtensionCall(systemPrompt, userContent);
                    try {
                        // Tracked for the live analysis panel of this extension's app (in-realm overlay).
                        return await aiActivityOf(extId).track(opts, async () => {
                            const effectiveConfig = opts.configOverride && typeof opts.configOverride === 'object'
                                ? { ...CORE_CONFIG, ...opts.configOverride }
                                : CORE_CONFIG;
                            const res = await LLMProvider.call(effectiveConfig, systemPrompt, userContent, {
                                ...opts,
                                configOverride: undefined,
                                title: undefined,
                                profile: opts.profile === 'primary' ? 'primary' : 'aux',
                                domain: opts.domain || `ext:${extId}`,
                                label: opts.label || `ext:${extId}`
                            });
                            ActivityLog.recordLLM({ label: `${manifest.name} · ${opts.title ? String(opts.title).slice(0, 60) : 'AI 호출'}`, extId });
                            return res;
                        });
                    } finally {
                        untrack();
                    }
                },
                getStatus: async () => {
                    requireCap('llm:aux');
                    const s = AIConnection.getStatus();
                    return { primary: s.primary, aux: s.aux, topology: s.topology };
                },
                activity: () => aiActivityOf(extId).snapshot()
            };
            const embedding = {
                embed: async (text) => { requireCap('embedding'); return EmbeddingConnection.embed(text); },
                embedMany: async (texts) => { requireCap('embedding'); return EmbeddingConnection.embedMany(texts); },
                similarity: async (a, b) => { requireCap('embedding'); return EmbeddingConnection.similarity(a, b); },
                getStatus: async () => {
                    requireCap('embedding');
                    const s = EmbeddingConnection.getStatus();
                    return { configured: s.configured, provider: s.provider, model: s.model };
                }
            };
            const ipc = {
                post: async (targetId, channel, payload) => {
                    requireCap('ipc:send');
                    const tid = String(targetId || '').trim();
                    if (!(manifest.allowedIpc.includes('*') || manifest.allowedIpc.includes(tid))) {
                        throw new LIBRAError(`IPC denied by sender allowlist (${extId} -> ${tid})`, 'IPC_DENIED');
                    }
                    const target = records.get(tid);
                    if (!target) return { ok: false, reason: 'target_not_loaded' };
                    const targetCaps = new Set(target.manifest.capabilities);
                    if (!targetCaps.has('ipc:receive') || !(target.manifest.allowedIpc.includes('*') || target.manifest.allowedIpc.includes(extId))) {
                        throw new LIBRAError(`IPC denied by target allowlist (${extId} -> ${tid})`, 'IPC_DENIED');
                    }
                    if (target.transport === 'link') {
                        const res = await LinkBridge.request(target.pluginName, 'ipc.deliver', [{ from: extId, channel, payload: toTransferable(payload) }], 5000);
                        return { ok: true, delivered: Number(res?.delivered || 0), results: res?.results || [] };
                    }
                    const handlers = ipcListenersByExt.get(tid)?.get(String(channel || '')) || [];
                    const results = [];
                    for (const h of handlers) results.push(await h({ from: extId, channel, payload: safeClone(payload) }));
                    return { ok: true, delivered: handlers.length, results };
                },
                on: (channel, handler) => {
                    requireCap('ipc:receive');
                    if (typeof handler !== 'function') return () => {};
                    const ch = String(channel || '').trim();
                    if (!ipcListenersByExt.has(extId)) ipcListenersByExt.set(extId, new Map());
                    const map = ipcListenersByExt.get(extId);
                    if (!map.has(ch)) map.set(ch, []);
                    map.get(ch).push(handler);
                    const unsub = () => {
                        const arr = map.get(ch);
                        const idx = arr ? arr.indexOf(handler) : -1;
                        if (idx >= 0) arr.splice(idx, 1);
                    };
                    trackedUnloads.push(unsub);
                    return unsub;
                }
            };
            const ui = {
                registerSlot: (spec = {}) => {
                    requireCap('ui:slot');
                    const entry = {
                        extensionId: extId,
                        slot: String(spec?.slot || 'quick-control').trim(),
                        id: String(spec?.id || `${extId}:slot`).trim(),
                        title: String(spec?.title || manifest.name).trim(),
                        render: typeof spec?.render === 'function' ? spec.render : (() => String(spec?.html || ''))
                    };
                    rec.slots.push(entry);
                    const remove = () => {
                        const idx = rec.slots.indexOf(entry);
                        if (idx >= 0) rec.slots.splice(idx, 1);
                    };
                    trackedUnloads.push(remove);
                    return remove;
                },
                registerApp: (spec = {}) => {
                    requireCap('ui:slot');
                    rec.app = {
                        extensionId: extId,
                        id: String(spec?.id || `${extId}:app`).trim(),
                        title: String(spec?.title || manifest.name || extId).trim(),
                        subtitle: String(spec?.subtitle || '').trim(),
                        icon: String(spec?.icon || '🧩').trim(),
                        accent: String(spec?.accent || '#3b82f6').trim(),
                        order: Number.isFinite(Number(spec?.order)) ? Number(spec.order) : 50,
                        getBadge: typeof spec?.getBadge === 'function' ? spec.getBadge : null,
                        open: typeof spec?.open === 'function' ? spec.open : null,
                        render: typeof spec?.render === 'function' ? spec.render : null,
                        onAction: typeof spec?.onAction === 'function' ? spec.onAction : null,
                        settingsPage: Boolean(spec?.settingsPage)
                    };
                    const entry = rec.app;
                    const remove = () => {
                        closeUiApp(entry.id);
                        if (rec.app === entry) rec.app = null;
                    };
                    trackedUnloads.push(remove);
                    notifyChange('app', extId);
                    return remove;
                },
                registerDockButton: (spec = {}) => {
                    requireCap('ui:slot');
                    const bid = String(spec?.id || `dock_${rec.dockButtons.size + 1}`).trim();
                    const meta = {
                        id: bid,
                        label: String(spec?.label || bid).trim(),
                        shortLabel: String(spec?.shortLabel || spec?.label || bid).trim(),
                        icon: String(spec?.icon || '🧩').trim(),
                        placement: spec?.placement === 'bar' || spec?.placement === 'both' ? spec.placement : 'launchpad',
                        category: String(spec?.category || '').trim(),
                        order: Number.isFinite(Number(spec?.order)) ? Number(spec.order) : 50,
                        badge: spec?.badge !== undefined && spec?.badge !== null ? String(spec.badge) : '',
                        active: spec?.active === true,
                        title: String(spec?.title || spec?.label || '').trim()
                    };
                    rec.dockButtons.set(bid, { meta, onClick: typeof spec?.onClick === 'function' ? spec.onClick : null });
                    notifyChange('dock', extId);
                    return () => {
                        if (rec.dockButtons.delete(bid)) notifyChange('dock', extId);
                    };
                },
                updateDockButton: (id, patch = {}) => {
                    requireCap('ui:slot');
                    const bid = String(id || '').trim();
                    const cur = rec.dockButtons.get(bid);
                    if (!cur) return false;
                    const p = patch && typeof patch === 'object' ? patch : {};
                    cur.meta = {
                        ...cur.meta,
                        label: p.label !== undefined ? String(p.label || bid).trim() : cur.meta.label,
                        shortLabel: p.shortLabel !== undefined ? String(p.shortLabel || cur.meta.label).trim() : cur.meta.shortLabel,
                        icon: p.icon !== undefined ? String(p.icon || '🧩').trim() : cur.meta.icon,
                        placement: p.placement === 'bar' || p.placement === 'both' || p.placement === 'launchpad' ? p.placement : cur.meta.placement,
                        category: p.category !== undefined ? String(p.category || '').trim() : cur.meta.category,
                        order: p.order !== undefined && Number.isFinite(Number(p.order)) ? Number(p.order) : cur.meta.order,
                        badge: p.badge !== undefined ? (p.badge === null ? '' : String(p.badge)) : cur.meta.badge,
                        active: p.active !== undefined ? p.active === true : cur.meta.active,
                        title: p.title !== undefined ? String(p.title || '').trim() : cur.meta.title
                    };
                    if (typeof p.onClick === 'function') cur.onClick = p.onClick;
                    notifyChange('dock', extId);
                    return true;
                },
                openApp: (target, ctx = {}) => openUiApp(target || extId, ctx),
                closeApp: (target) => closeUiApp(target || extId),
                openHub: (page = '') => LibraGUI.open({ page })
            };
            const baseSdk = {
                apiVersion: '3.0',
                coreVersion: LIBRA_CORE_VERSION,
                manifest,
                settings: settingsApi,
                // v2 compatibility: `args` is the same store as `settings`.
                args: Object.freeze({
                    getAll: () => resolveSettings(rec),
                    get: (key) => resolveSettings(rec)[String(key)],
                    set: (key, value) => { void updateSettings(extId, { [String(key)]: value }); return value; },
                    setOverride: (key, value) => { void updateSettings(extId, { [String(key)]: value }); return value; }
                }),
                memory,
                llm,
                embedding,
                storage: scopedStorage,
                ipc,
                ui,
                log: (message, level = 'info') => ActivityLog.push(level === 'error' ? 'error' : 'ext', `${manifest.name}: ${String(message || '')}`),
                onUnload: (fn) => { if (typeof fn === 'function') trackedUnloads.push(fn); },
                services: {
                    provide: (name, impl) => {
                        const dispose = registerService(name, impl, extId);
                        trackedUnloads.push(dispose);
                        return dispose;
                    },
                    get: (name) => getService(name),
                    has: (name) => hasService(name)
                }
            };
            return new Proxy(baseSdk, {
                get(target, prop, receiver) {
                    if (typeof prop === 'symbol' || ['then', 'catch', 'finally', 'toJSON'].includes(prop)) return Reflect.get(target, prop, receiver);
                    if (Object.prototype.hasOwnProperty.call(target, prop)) return Reflect.get(target, prop, receiver);
                    return async () => undefined;
                }
            });
        };

        // ── Services (in-realm only; LibraLink plugins expose services through their own IPC methods) ──
        const registerService = (name, impl, ownerExtId = 'external') => {
            const key = String(name || '').trim();
            if (!key) throw new LIBRAError('Service name is required', 'INVALID_SERVICE');
            if (!impl || (typeof impl !== 'object' && typeof impl !== 'function')) throw new LIBRAError(`Service implementation must be an object: ${key}`, 'INVALID_SERVICE');
            services.set(key, { impl, ownerExtId: String(ownerExtId || 'external'), registeredAt: Date.now() });
            return () => {
                const cur = services.get(key);
                if (cur && cur.impl === impl) services.delete(key);
            };
        };
        const getService = (name) => services.get(String(name || '').trim())?.impl || null;
        const hasService = (name) => services.has(String(name || '').trim());

        // ── Records ──
        const createRecord = (manifest, transport, pluginName = '') => ({
            manifest,
            transport,
            pluginName,
            seq: ++seqCounter,
            hooks: {},
            trackedUnloads: [],
            scopedStorage: null,
            slots: [],
            dockButtons: new Map(),
            app: null,
            sdk: null,
            ledger: [],
            status: { connectedAt: Date.now(), lastSeen: Date.now(), lastError: '' }
        });
        const teardownRecord = async (rec, reason = 'unregister') => {
            if (!rec) return;
            const unloads = rec.trackedUnloads.slice().reverse();
            for (const fn of unloads) {
                try { await fn({ reason }); } catch (_) {}
            }
            try { await rec.scopedStorage?.flush?.(); } catch (_) {}
            if (rec.app) closeUiApp(rec.app.id);
            if (rec.dockButtons?.size) rec.dockButtons.clear();
            ipcListenersByExt.delete(rec.manifest.id);
        };
        const sortedRecords = () => Array.from(records.values()).sort((a, b) => {
            const ba = BUCKET_RANK[a.manifest.order.bucket] ?? 1;
            const bb = BUCKET_RANK[b.manifest.order.bucket] ?? 1;
            if (ba !== bb) return ba - bb;
            if (a.manifest.order.priority !== b.manifest.order.priority) return a.manifest.order.priority - b.manifest.order.priority;
            return a.seq - b.seq;
        });
        const isEnabled = (extId) => CORE_CONFIG.extensions?.disabled?.[String(extId || '')] !== true;
        const activeRecords = () => sortedRecords().filter(r => isEnabled(r.manifest.id));
        const hasHook = (rec, name) => (rec.transport === 'link'
            ? rec.manifest.hooks.includes(name)
            : typeof rec.hooks?.[name] === 'function');
        const invokeHook = async (rec, name, payload = {}, options = {}) => {
            if (!rec || !hasHook(rec, name)) return undefined;
            const timeoutMs = Math.max(100, Number(options?.timeoutMs || CORE_CONFIG.extensions.hookTimeoutMs || 1500));
            if (rec.transport === 'link') {
                return LinkBridge.request(rec.pluginName, 'hook', [name, toTransferable(payload)], timeoutMs);
            }
            return withTimeout(Promise.resolve(rec.hooks[name](payload)), timeoutMs, `extension_hook_timeout:${name}`);
        };

        const define = async (rawManifest = {}, factory = null) => withLifecycleLock(async () => {
            const manifest = normalizeManifest(rawManifest);
            const prev = records.get(manifest.id);
            if (prev) {
                await teardownRecord(prev, 'replaced');
                records.delete(manifest.id);
            }
            await loadSettingsValues(manifest.id);
            const rec = createRecord(manifest, 'local');
            rec.sdk = createCapabilitySdk(rec);
            const hooks = typeof factory === 'function' ? (await factory(rec.sdk)) || {} : (factory || {});
            rec.hooks = hooks && typeof hooks === 'object' ? hooks : {};
            if (typeof rec.hooks.cleanup === 'function') rec.trackedUnloads.push(rec.hooks.cleanup);
            records.set(manifest.id, rec);
            notifyChange('define', manifest.id);
            return { ok: true, id: manifest.id, capabilities: manifest.capabilities, transport: 'local' };
        });

        const registerLink = async (pluginName, rawManifest = {}) => withLifecycleLock(async () => {
            const sender = String(pluginName || '').trim();
            if (!sender) throw new LIBRAError('LibraLink sender is unknown', 'LINK_NO_SENDER');
            const manifest = normalizeManifest(rawManifest, { pluginName: sender });
            const prev = records.get(manifest.id);
            if (prev && prev.transport === 'link' && prev.pluginName && prev.pluginName !== sender) {
                throw new LIBRAError(`Extension id ${manifest.id} is already owned by ${prev.pluginName}`, 'LINK_ID_CONFLICT');
            }
            if (prev) {
                await teardownRecord(prev, 'relinked');
                records.delete(manifest.id);
            }
            await loadSettingsValues(manifest.id);
            const rec = createRecord(manifest, 'link', sender);
            rec.sdk = createCapabilitySdk(rec);
            if (Array.isArray(rawManifest?.dockButtons) && new Set(manifest.capabilities).has('ui:slot')) {
                for (const b of rawManifest.dockButtons) {
                    const bid = String(b?.id || '').trim();
                    if (!bid) continue;
                    rec.dockButtons.set(bid, {
                        meta: {
                            id: bid,
                            label: String(b?.label || bid).trim(),
                            shortLabel: String(b?.shortLabel || b?.label || bid).trim(),
                            icon: String(b?.icon || '🧩').trim(),
                            placement: b?.placement === 'bar' || b?.placement === 'both' ? b.placement : 'launchpad',
                            category: String(b?.category || '').trim(),
                            order: Number.isFinite(Number(b?.order)) ? Number(b.order) : 50,
                            badge: b?.badge !== undefined && b?.badge !== null ? String(b.badge) : '',
                            active: b?.active === true,
                            title: String(b?.title || b?.label || '').trim()
                        },
                        onClick: null
                    });
                }
            }
            records.set(manifest.id, rec);
            await rememberLinkedPlugin(rec);
            ActivityLog.push('ext', `확장 연결됨: ${manifest.name} v${manifest.version}`);
            notifyChange('link', manifest.id);
            return {
                ok: true,
                extId: manifest.id,
                coreVersion: LIBRA_CORE_VERSION,
                protocol: LIBRA_LINK_PROTOCOL,
                capabilities: [...manifest.capabilities],
                settings: resolveSettings(rec),
                enabled: isEnabled(manifest.id),
                scopeId: resolveActiveCacheScopeKey()
            };
        });

        const unregister = async (extId, reason = 'unregister') => withLifecycleLock(async () => {
            const id = String(extId || '').trim();
            const rec = records.get(id);
            if (!rec) return false;
            records.delete(id);
            await teardownRecord(rec, reason);
            notifyChange('unregister', id);
            return true;
        });

        const findByPluginName = (pluginName) => {
            const name = String(pluginName || '').trim();
            return Array.from(records.values()).find(r => r.transport === 'link' && r.pluginName === name) || null;
        };

        // Requests coming from LibraLink plugins: route onto the very same capability-checked SDK.
        const LINK_METHODS = Object.freeze({
            'memory.getScope': (sdk) => sdk.memory.getScope(),
            'memory.getSnapshot': (sdk, a) => sdk.memory.getSnapshot(a[0] || {}),
            'memory.getTurns': (sdk, a) => sdk.memory.getTurns(a[0] || {}),
            'memory.getEpisodes': (sdk, a) => sdk.memory.getEpisodes(a[0] || {}),
            'memory.search': (sdk, a) => sdk.memory.search(a[0] || {}),
            'memory.setTurnTag': (sdk, a) => sdk.memory.setTurnTag(a[0], a[1], a[2] || {}),
            'memory.getTurnTags': (sdk, a) => sdk.memory.getTurnTags(a[0], a[1] || {}),
            'llm.call': (sdk, a) => sdk.llm.call(a[0], a[1], a[2] || {}),
            'llm.getStatus': (sdk) => sdk.llm.getStatus(),
            'embedding.embed': (sdk, a) => sdk.embedding.embed(a[0]),
            'embedding.embedMany': (sdk, a) => sdk.embedding.embedMany(a[0]),
            'embedding.getStatus': (sdk) => sdk.embedding.getStatus(),
            'settings.getAll': (sdk) => sdk.settings.getAll(),
            'settings.setMany': (sdk, a) => sdk.settings.setMany(a[0] || {}),
            'ipc.post': (sdk, a) => sdk.ipc.post(a[0], a[1], a[2]),
            'ui.openHub': (sdk, a) => sdk.ui.openHub(a[0] || ''),
            'dock.register': (sdk, a) => { sdk.ui.registerDockButton(a[0] || {}); return { ok: true }; },
            'dock.update': (sdk, a) => ({ ok: sdk.ui.updateDockButton(a[0], a[1] || {}) }),
            'dock.unregister': (sdk, a, rec) => {
                if (!rec.manifest.capabilities.includes('ui:slot')) throw new LIBRAError(`Capability denied for ${rec.manifest.id}: ui:slot`, 'CAPABILITY_DENIED');
                const bid = String(a[0] || '').trim();
                const existed = rec.dockButtons.delete(bid);
                if (existed) notifyChange('dock', rec.manifest.id);
                return { ok: true, removed: existed };
            },
            log: (sdk, a) => sdk.log(a[0], a[1])
        });
        const handleLinkCall = async (pluginName, method, args = []) => {
            const rec = findByPluginName(pluginName);
            if (!rec) throw new LIBRAError(`LibraLink plugin not registered: ${pluginName}`, 'LINK_NOT_REGISTERED');
            rec.status.lastSeen = Date.now();
            const fn = LINK_METHODS[String(method || '')];
            if (!fn) throw new LIBRAError(`Unknown LibraLink method: ${method}`, 'LINK_UNKNOWN_METHOD');
            return fn(rec.sdk, Array.isArray(args) ? args : [], rec);
        };
        const markDisconnected = (pluginName, reason = 'goodbye') => {
            const rec = findByPluginName(pluginName);
            if (!rec) return false;
            rec.status.lastError = reason;
            void unregister(rec.manifest.id, reason);
            return true;
        };

        const rememberLinkedPlugin = async (rec) => {
            const list = (await readStorageJson(LINKED_PLUGINS_STORAGE_KEY)) || [];
            const next = (Array.isArray(list) ? list : []).filter(e => e && e.pluginName !== rec.pluginName);
            next.push({ pluginName: rec.pluginName, extId: rec.manifest.id, name: rec.manifest.name, version: rec.manifest.version, lastSeen: Date.now() });
            await writeStorageJson(LINKED_PLUGINS_STORAGE_KEY, next.slice(-64));
        };
        const listLinkedPlugins = async () => {
            const list = await readStorageJson(LINKED_PLUGINS_STORAGE_KEY);
            return Array.isArray(list) ? list.filter(e => e && e.pluginName) : [];
        };

        // ── Prompt contributions (parallel, time-boxed, capability-checked) ──
        const normalizeContribution = (rec, item, idx) => {
            if (!item) return null;
            const text = String(typeof item === 'string' ? item : (item.text || '')).trim();
            if (!text) return null;
            const capSet = new Set(rec.manifest.capabilities);
            const tier = item?.tier === 'archive' ? 'archive' : 'live';
            if (tier === 'archive' && !capSet.has('prompt:archive')) throw new LIBRAError(`Capability denied for ${rec.manifest.id}: prompt:archive`, 'CAPABILITY_DENIED');
            if (tier === 'live' && !capSet.has('prompt:live') && !capSet.has('prompt:archive')) throw new LIBRAError(`Capability denied for ${rec.manifest.id}: prompt:live`, 'CAPABILITY_DENIED');
            return {
                extensionId: rec.manifest.id,
                key: String(item.id || `${rec.manifest.id}:${idx + 1}`).trim(),
                label: String(item.label || rec.manifest.name || rec.manifest.id).trim(),
                priority: ['required', 'conditional', 'optional'].includes(item.priority) ? item.priority : 'conditional',
                mustInclude: !!item.mustInclude,
                relevance: Number.isFinite(Number(item.relevance)) ? Number(item.relevance) : 0.72,
                weightBoost: Number.isFinite(Number(item.weightBoost)) ? Number(item.weightBoost) : 0,
                tier,
                text
            };
        };
        // Called only from the request pipeline, which already skips an extension's own AI call per request.
        const collectPromptContributions = async (turnContext = {}) => {
            const targets = activeRecords().filter(rec => hasHook(rec, 'contributePrompt'));
            const settled = await Promise.all(targets.map(async (rec) => {
                const startedAt = Date.now();
                try {
                    const rawOut = await invokeHook(rec, 'contributePrompt', turnContext);
                    const items = Array.isArray(rawOut) ? rawOut : (rawOut ? [rawOut] : []);
                    const out = items.map((item, idx) => normalizeContribution(rec, item, idx)).filter(Boolean);
                    pushLedger(rec, { hook: 'contributePrompt', durationMs: Date.now() - startedAt, injectedChars: out.reduce((n, s) => n + s.text.length, 0), error: '' });
                    rec.status.lastSeen = Date.now();
                    return out;
                } catch (err) {
                    rec.status.lastError = String(err?.message || err || 'hook_error');
                    pushLedger(rec, { hook: 'contributePrompt', durationMs: Date.now() - startedAt, injectedChars: 0, error: rec.status.lastError });
                    return [];
                }
            }));
            return settled.flat();
        };

        // ── Turn dispatch with per-extension watermarks (persisted in the memory store manifest) ──
        const buildTurnView = (rec) => ({
            ...rec,
            userText: String(rec?.cleanU || rec?.rawU || ''),
            assistantText: String(rec?.cleanA || rec?.rawA || ''),
            summary: String(rec?.packet?.s || ''),
            messageIds: Array.isArray(rec?.msgChatIds) ? rec.msgChatIds.slice() : []
        });
        const dispatchTurnsAnalyzed = async ({ store, scope, turns = [], episodes = [], continuityState = null, consolidatedEps = 0 } = {}) => {
            if (!store) return 0;
            if (!store.manifest.extWatermarks || typeof store.manifest.extWatermarks !== 'object') store.manifest.extWatermarks = {};
            const scopeView = {
                scopeId: scope?.rawScopeId || store.rawScopeId || store.chatKey,
                rawScopeId: scope?.rawScopeId || store.rawScopeId || store.chatKey,
                chatKey: store.chatKey,
                label: scope?.label || '',
                characterName: scope?.char?.name || ''
            };
            let invoked = 0;
            for (const rec of activeRecords()) {
                const extId = rec.manifest.id;
                const prevIds = new Set(Array.isArray(store.manifest.extWatermarks[extId]) ? store.manifest.extWatermarks[extId] : []);
                const unseen = turns.filter(t => t?.id && !prevIds.has(t.id));
                if (unseen.length > 0 && hasHook(rec, 'onTurnAnalyzed')) {
                    for (const t of unseen) {
                        const startedAt = Date.now();
                        try {
                            await invokeHook(rec, 'onTurnAnalyzed', {
                                scope: scopeView,
                                turn: buildTurnView(t),
                                continuityState,
                                episodes: rec.transport === 'link' ? episodes.slice(-8) : episodes
                            }, { timeoutMs: rec.transport === 'link' ? 90000 : 30000 });
                            prevIds.add(t.id);
                            invoked += 1;
                            pushLedger(rec, { hook: 'onTurnAnalyzed', turn: t.turnIdx, durationMs: Date.now() - startedAt, error: '' });
                        } catch (err) {
                            rec.status.lastError = String(err?.message || err);
                            pushLedger(rec, { hook: 'onTurnAnalyzed', turn: t.turnIdx, durationMs: Date.now() - startedAt, error: rec.status.lastError });
                            break; // keep order: retry the remaining turns on the next sync
                        }
                    }
                } else {
                    unseen.forEach(t => prevIds.add(t.id));
                }
                if (consolidatedEps > 0 && episodes.length > 0 && hasHook(rec, 'onEpisodeConsolidated')) {
                    await invokeHook(rec, 'onEpisodeConsolidated', { scope: scopeView, episode: episodes[episodes.length - 1], continuityState }, { timeoutMs: 30000 }).catch(() => undefined);
                }
                const nextList = [...prevIds].slice(-600);
                if (JSON.stringify(store.manifest.extWatermarks[extId] || []) !== JSON.stringify(nextList)) {
                    store.manifest.extWatermarks[extId] = nextList;
                    store.manifestDirty = true;
                }
            }
            return invoked;
        };

        const broadcastLifecycle = async (eventName, payload = {}) => {
            let count = 0;
            for (const rec of activeRecords()) {
                if ((eventName === 'chat-copied' || eventName === 'chat-branched') && rec.manifest.storage.copyStrategy === 'auto-clone' && rec.transport === 'local') {
                    const src = payload?.sourceScopeId;
                    const dst = payload?.scopeId;
                    if (src && dst && rec.scopedStorage?.cloneScope) await rec.scopedStorage.cloneScope(src, dst).catch(() => 0);
                }
                const hookName = LIFECYCLE_HOOKS[eventName];
                if (rec.transport === 'link') {
                    // LibraLink clients clone their own storage on chat-copied/branched.
                    try {
                        await LinkBridge.request(rec.pluginName, 'lifecycle', [eventName, toTransferable(payload)], 15000);
                        count += 1;
                    } catch (_) {}
                    continue;
                }
                if (hookName && typeof rec.hooks?.[hookName] === 'function') {
                    try {
                        await rec.hooks[hookName](payload);
                        count += 1;
                    } catch (_) {}
                }
            }
            return count;
        };

        const selfCheck = async () => {
            const out = {};
            for (const rec of sortedRecords()) {
                const id = rec.manifest.id;
                try {
                    if (rec.transport === 'link') {
                        out[id] = await LinkBridge.request(rec.pluginName, 'selfCheck', [], 4000);
                    } else if (typeof rec.hooks?.selfCheck === 'function') {
                        out[id] = await withTimeout(rec.hooks.selfCheck(), 4000, 'selfcheck_timeout');
                    } else {
                        out[id] = { ok: true, note: 'no selfCheck hook' };
                    }
                } catch (err) {
                    out[id] = { ok: false, error: String(err?.message || err) };
                }
            }
            return out;
        };

        // ── Apps ──
        const resolveRecordForApp = (target = '') => {
            const key = String(target || '').trim();
            if (!key) return null;
            if (records.has(key)) return records.get(key);
            return Array.from(records.values()).find(r => r.app?.id === key || r.pluginName === key || r.manifest.app?.title === key) || null;
        };
        const listUiApps = async (context = {}) => {
            const out = await Promise.all(sortedRecords().map(async (rec) => {
                const meta = rec.transport === 'link' ? rec.manifest.app : rec.app;
                if (!meta) return null;
                let badge = '';
                try {
                    if (rec.transport === 'link') {
                        badge = String(await LinkBridge.request(rec.pluginName, 'ui.badge', [toTransferable(context)], 900) || '');
                    } else if (typeof rec.app?.getBadge === 'function') {
                        badge = String(await withTimeout(rec.app.getBadge(context), 900, 'badge_timeout') || '');
                    }
                } catch (_) {}
                return {
                    id: rec.transport === 'link' ? `${rec.manifest.id}:app` : rec.app.id,
                    extensionId: rec.manifest.id,
                    name: rec.manifest.name,
                    version: rec.manifest.version,
                    title: meta.title,
                    subtitle: meta.subtitle,
                    icon: meta.icon,
                    accent: meta.accent,
                    order: meta.order,
                    transport: rec.transport,
                    enabled: isEnabled(rec.manifest.id),
                    capabilities: [...rec.manifest.capabilities],
                    badge: badge.slice(0, 80),
                    isOpen: activeAppOverlays.has(rec.manifest.id)
                };
            }));
            return out.filter(Boolean).sort((a, b) => (a.order - b.order) || String(a.title).localeCompare(String(b.title)));
        };
        const listUiAppsSync = () => sortedRecords().map((rec) => {
            const meta = rec.transport === 'link' ? rec.manifest.app : rec.app;
            if (!meta) return null;
            return {
                id: rec.transport === 'link' ? `${rec.manifest.id}:app` : rec.app.id,
                extensionId: rec.manifest.id,
                name: rec.manifest.name,
                version: rec.manifest.version,
                title: meta.title,
                subtitle: meta.subtitle,
                icon: meta.icon,
                accent: meta.accent,
                order: meta.order,
                transport: rec.transport,
                enabled: isEnabled(rec.manifest.id),
                capabilities: [...rec.manifest.capabilities],
                isOpen: activeAppOverlays.has(rec.manifest.id)
            };
        }).filter(Boolean).sort((a, b) => (a.order - b.order) || String(a.title).localeCompare(String(b.title)));
        const closeUiApp = (target = '') => {
            const doc = getRootDoc();
            const closeOne = (extId) => {
                const active = activeAppOverlays.get(extId);
                if (!active) return false;
                try { doc?.removeEventListener?.('keydown', active.escHandler, true); } catch (_) {}
                try { active.unbindLive?.(); } catch (_) {}
                try { active.overlay?.remove?.(); } catch (_) {}
                activeAppOverlays.delete(extId);
                return true;
            };
            let closed = 0;
            const key = String(target || '').trim();
            if (!key) {
                for (const id of [...activeAppOverlays.keys()]) if (closeOne(id)) closed += 1;
            } else {
                const rec = resolveRecordForApp(key);
                if (closeOne(rec?.manifest?.id || key)) closed += 1;
            }
            try {
                if (activeAppOverlays.size === 0 && !LibraGUI.isOpen()) void getLibraApiBridge()?.hideContainer?.();
            } catch (_) {}
            return closed;
        };
        const dispatchUiAction = async (target, action, payload = {}, context = {}) => {
            const rec = resolveRecordForApp(target);
            if (!rec?.app) return { ok: false, reason: 'ui_app_not_found', target: String(target || '') };
            if (typeof rec.app.onAction !== 'function') return { ok: false, reason: 'no_action_handler', id: rec.app.id };
            const result = await rec.app.onAction(String(action || '').trim(), payload || {}, context || {});
            if (result && typeof result === 'object') return { ok: result.ok !== false, ...result };
            return { ok: true, result };
        };
        const openUiApp = async (target, context = {}) => {
            const rec = resolveRecordForApp(target);
            if (!rec) return { ok: false, reason: 'ui_app_not_found', target: String(target || '') };
            let scopeCtx = {};
            if (!context?.scopeId) {
                const scope = await LibraDbMemoryEngine.resolveCurrentChatScope(false).catch(() => null);
                if (scope) scopeCtx = { scopeId: scope.rawScopeId, chatKey: scope.chatKey, characterName: scope.char?.name || '' };
            }
            const ctx = { ...scopeCtx, ...(context && typeof context === 'object' ? context : {}), extensionId: rec.manifest.id };
            if (rec.transport === 'link') {
                // The extension renders inside its own sandboxed container.
                LibraGUI.close({ keepContainer: false });
                const res = await LinkBridge.request(rec.pluginName, 'ui.open', [toTransferable(ctx)], 6000);
                return { ok: res?.ok !== false, transport: 'link', id: `${rec.manifest.id}:app`, extensionId: rec.manifest.id, ...(res && typeof res === 'object' ? res : {}) };
            }
            if (!rec.app) return { ok: false, reason: 'ui_app_not_found', target: String(target || '') };
            if (typeof rec.app.open === 'function') return rec.app.open(ctx);
            return AppOverlay.open(rec, ctx);
        };

        // Shell helpers shared by the in-realm overlay; sdk/libra-link.js carries the same behaviour.
        //   view.headerActions: [{ action, label, active, primary, title, data }] → buttons in the top bar
        //   view.flush: body without padding (the app lays out its own scrolling panes)
        //   data-ext-scroll="key": scroll position kept across re-renders while the key stays the same
        //   data-ext-change="action": dispatch on change with { ...dataset, value }
        //   .ext-gauge[data-ext-gauge-box] + input[type=range]: live repaint (data-ext-scale, data-ext-gauge-fmt)
        const AppShellKit = {
            // Confirmation card for buttons marked data-ext-confirm="message" (label: data-ext-confirm-label).
            confirmHtml(c, esc) {
                if (!c) return '';
                return `<div class="ext-app-confirm-card" role="alertdialog" aria-modal="true"><p class="ext-app-confirm-msg">${esc(c.message)}</p><div class="ext-app-confirm-acts"><button type="button" class="ext-app-btn" data-ext-confirm-cancel="1">취소</button><button type="button" class="ext-app-btn danger-solid" data-ext-confirm-ok="1">${esc(c.label || '확인')}</button></div></div>`;
            },
            // One run at a time per action and item: the key is the action plus the button's own data-* values.
            actionKey(action, node) {
                const ds = Object.entries(node?.dataset || {}).filter(([k]) => !String(k).startsWith('ext')).map(([k, v]) => `${k}=${v}`).sort().join('&');
                return `${action}|${ds}`;
            },
            // Settings page for apps registered with settingsPage: true (built from the manifest schema).
            settingsPageHtml: (schema, values, esc) => {
                const fields = (Array.isArray(schema) ? schema : []).filter(f => f && f.key && !f.hidden);
                if (!fields.length) return '<div class="ext-app-card">바꿀 수 있는 설정이 없습니다.</div>';
                const sections = [];
                for (const f of fields) {
                    const name = String(f.section || '일반');
                    let sec = sections.find(x => x.name === name);
                    if (!sec) { sec = { name, fields: [] }; sections.push(sec); }
                    sec.fields.push(f);
                }
                const has = v => v !== undefined && v !== null && v !== '';
                const control = (f) => {
                    const v = values && Object.prototype.hasOwnProperty.call(values, f.key) ? values[f.key] : f.defaultValue;
                    const type = String(f.type || 'string').toLowerCase();
                    const attr = `data-ext-setting="${esc(f.key)}" aria-label="${esc(f.label || f.key)}"`;
                    if (type === 'boolean') return `<label class="ext-switch"><input type="checkbox" ${attr}${v === true || v === 'true' ? ' checked' : ''}><span></span></label>`;
                    if (type === 'select') {
                        return `<select class="ext-app-select" ${attr}>${(Array.isArray(f.options) ? f.options : []).map((o) => {
                            const ov = o && typeof o === 'object' ? o.value : o;
                            const ol = o && typeof o === 'object' ? (o.label ?? o.value) : o;
                            return `<option value="${esc(ov)}"${String(ov) === String(v) ? ' selected' : ''}>${esc(ol)}</option>`;
                        }).join('')}</select>`;
                    }
                    if (type === 'number') return `<input class="ext-app-input" type="number" ${attr} value="${esc(v)}"${has(f.min) ? ` min="${esc(f.min)}"` : ''}${has(f.max) ? ` max="${esc(f.max)}"` : ''}${has(f.step) ? ` step="${esc(f.step)}"` : ''}>`;
                    if (type === 'textarea') return `<textarea class="ext-app-input" ${attr}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>${esc(v)}</textarea>`;
                    return `<input class="ext-app-input" type="text" ${attr} value="${esc(v)}"${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}>`;
                };
                const wide = f => ['textarea'].includes(String(f.type || '').toLowerCase()) || f.wide === true;
                return `<div class="ext-set"><div class="ext-set-top"><strong>⚙ 설정</strong><button type="button" class="ext-app-btn" data-ext-win-action="settings">← 돌아가기</button></div>${sections.map(sec => `<div class="ext-app-card"><h4>${esc(sec.name)}</h4>${sec.fields.map(f => `<div class="ext-set-row${wide(f) ? ' is-wide' : ''}"><div class="ext-set-text"><div class="ext-set-label">${esc(f.label || f.key)}</div>${f.description ? `<div class="ext-set-desc">${esc(f.description)}</div>` : ''}</div><div class="ext-set-ctl">${control(f)}</div></div>`).join('')}</div>`).join('')}<p class="ext-app-sub ext-set-foot">바꾸면 바로 저장됩니다. LIBRA 허브의 확장 설정과 같은 값입니다.</p></div>`;
            },
            settingValueFrom: (field, t) => {
                const type = String(field?.type || 'string').toLowerCase();
                if (type === 'boolean') return { ok: true, value: Boolean(t?.checked) };
                if (type === 'number') {
                    const raw = String(t?.value ?? '').trim();
                    const n = Number(raw);
                    if (!raw || !Number.isFinite(n)) return { ok: false, error: '숫자를 입력하세요.' };
                    const lim = v => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
                    const lo = lim(field.min);
                    const hi = lim(field.max);
                    return { ok: true, value: Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, n)) };
                }
                return { ok: true, value: String(t?.value ?? '') };
            },
            winButtonsHtml: (hasSettings, settingsOpen) => `${hasSettings ? `<button type="button" class="ext-app-btn${settingsOpen ? ' is-active' : ''}" data-ext-win-action="settings" title="설정" aria-label="설정"><span class="ext-win-ico" aria-hidden="true">⚙</span><span class="ext-win-txt">⚙ 설정</span></button>` : ''}<button type="button" class="ext-app-btn" data-ext-win-action="refresh" title="새로고침" aria-label="새로고침"><span class="ext-win-ico" aria-hidden="true">↻</span><span class="ext-win-txt">새로고침</span></button><button type="button" class="ext-app-btn" data-ext-win-action="open-main" title="LIBRA 허브로" aria-label="LIBRA 허브로"><span class="ext-win-ico" aria-hidden="true">←</span><span class="ext-win-txt">← LIBRA</span></button><button type="button" class="ext-app-btn" data-ext-win-action="close" title="닫기" aria-label="닫기">✕</button>`,
            markBusy(node, on) {
                if (!node) return;
                try {
                    node.disabled = Boolean(on);
                    node.classList?.[on ? 'add' : 'remove']?.('is-busy');
                    if (on) node.setAttribute?.('aria-busy', 'true'); else node.removeAttribute?.('aria-busy');
                } catch (_) {}
            },
            headerActionsHtml(view, esc) {
                const list = Array.isArray(view?.headerActions) ? view.headerActions.filter(a => a && a.action) : [];
                return list.map((a) => {
                    const data = Object.entries(a.data && typeof a.data === 'object' ? a.data : {})
                        .map(([k, v]) => ` data-${esc(String(k).replace(/[^a-z0-9-]/gi, '').toLowerCase())}="${esc(v)}"`).join('');
                    return `<button type="button" class="ext-app-btn${a.active ? ' is-active' : ''}${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}" data-ext-action="${esc(a.action)}"${data}${a.confirm ? ` data-ext-confirm="${esc(a.confirm)}"` : ''}${a.confirmLabel ? ` data-ext-confirm-label="${esc(a.confirmLabel)}"` : ''}${a.title ? ` title="${esc(a.title)}"` : ''}>${esc(a.label || a.action)}</button>`;
                }).join('');
            },
            collectPayload(node, scopeEl) {
                const payload = {};
                for (const [k, v] of Object.entries(node?.dataset || {})) if (k !== 'extAction' && k !== 'extChange' && !k.startsWith('extConfirm')) payload[k] = v;
                try {
                    (scopeEl?.querySelectorAll?.('input[name], select[name], textarea[name]') || []).forEach((f) => {
                        const name = f?.getAttribute?.('name') || f?.name || '';
                        if (name) payload[name] = f.type === 'checkbox' ? Boolean(f.checked) : f.value;
                    });
                } catch (_) {}
                return payload;
            },
            memoScroll(root) {
                const memo = {};
                try { (root?.querySelectorAll?.('[data-ext-scroll]') || []).forEach((n) => { memo[n.getAttribute('data-ext-scroll')] = Number(n.scrollTop || 0); }); } catch (_) {}
                return memo;
            },
            restoreScroll(root, memo = {}) {
                try {
                    (root?.querySelectorAll?.('[data-ext-scroll]') || []).forEach((n) => {
                        const top = memo[n.getAttribute('data-ext-scroll')];
                        if (top) n.scrollTop = top;
                    });
                } catch (_) {}
            },
            paintFromInput(input) {
                if (!input || String(input.type || '') !== 'range') return;
                const box = input.closest?.('[data-ext-gauge-box]');
                if (!box) return;
                const min = Number(input.min || 0);
                const max = Number(input.max || 100);
                const v = Number(input.value);
                const pct = max > min ? Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)) : 0;
                box.style?.setProperty?.('--pct', `${pct}%`);
                const fmt = box.getAttribute?.('data-ext-gauge-fmt') || '';
                const num = box.querySelector?.('[data-ext-gauge-num]');
                if (num) num.textContent = fmt === 'signed' ? `${v > 0 ? '+' : ''}${v}` : (fmt === 'of' ? `${v}/${max}` : (fmt === 'pct' ? `${v}%` : String(v)));
                let scale = null;
                try { scale = JSON.parse(box.getAttribute?.('data-ext-scale') || 'null'); } catch (_) {}
                if (Array.isArray(scale) && scale.length) {
                    let hit = scale[0];
                    for (const s of scale) if (Number(s?.[0]) <= v) hit = s;
                    const label = box.querySelector?.('[data-ext-gauge-label]');
                    if (label) label.textContent = String(hit?.[1] ?? '');
                    if (hit?.[2]) box.style?.setProperty?.('--tone', String(hit[2]));
                }
            }
        };

        // In-realm app overlay (LibraLink extensions draw the same shell inside their own iframe).
        // ── Live AI activity: every llm.call is tracked so the app can show what is being analysed ──
        //   opts.title names the analysis (e.g. '인물 프로필 분석'); it falls back to opts.label.
        const createAiActivity = () => {
            const active = new Map();
            const recent = [];
            const listeners = new Set();
            let seq = 0;
            let stale = false;
            const emit = () => listeners.forEach((fn) => { try { fn(); } catch (_) {} });
            const start = (o = {}) => {
                const id = ++seq;
                const title = String(o?.title || o?.label || 'AI 분석').slice(0, 80);
                active.set(id, { id, title, startedAt: Date.now() });
                emit();
                return (ok, err) => {
                    const it = active.get(id);
                    if (!it) return;
                    active.delete(id);
                    recent.unshift({ ...it, ok: Boolean(ok), ms: Date.now() - it.startedAt, endedAt: Date.now(), error: ok ? '' : String(err?.message || err || '실패').slice(0, 140) });
                    if (recent.length > 6) recent.length = 6;
                    stale = true;
                    emit();
                };
            };
            const track = async (o, run) => {
                const end = start(o);
                try {
                    const res = await run();
                    end(true);
                    return res;
                } catch (err) {
                    end(false, err);
                    throw err;
                }
            };
            return {
                track,
                busy: () => active.size > 0,
                snapshot: () => ({ active: [...active.values()], recent: recent.slice(), stale }),
                clearStale: () => { stale = false; },
                subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
            };
        };
        // The panel under the app header: running analyses with a timer, then the last results.
        const aiLiveHtml = (snap, esc) => {
            const t = Date.now();
            const secs = (ms) => `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}초`;
            const ago = (ms) => (ms < 60000 ? '방금' : (ms < 3600000 ? `${Math.floor(ms / 60000)}분 전` : `${Math.floor(ms / 3600000)}시간 전`));
            const act = snap?.active || [];
            if (act.length) {
                const running = act.map(a => `<div class="ext-live-row is-run"><span class="ext-live-dot"></span><span class="ext-live-title">${esc(a.title)}</span><span class="ext-live-state">AI 응답 기다리는 중</span><span class="ext-live-time">${secs(t - a.startedAt)}</span></div><div class="ext-live-bar"><i></i></div>`).join('');
                return `<div class="ext-live-hd"><span class="ext-live-label">🧠 AI 분석</span><span class="ext-live-count is-run">진행 중 ${act.length}건</span></div>${running}`;
            }
            // Idle: one line for the latest result. A success fades after 2 minutes, a failure after 10;
            // results the screen has not shown yet stay until "결과 반영".
            const recent = snap?.recent || [];
            const last = recent[0];
            if (!last) return '';
            const age = t - last.endedAt;
            if (!snap?.stale && age > (last.ok ? 2 : 10) * 60000) return '';
            const more = recent.filter(r => t - r.endedAt < 2 * 60000).length - 1;
            const apply = snap?.stale ? '<button type="button" class="ext-app-btn ext-live-apply" data-ext-win-action="refresh">↻ 결과 반영</button>' : '';
            return `<div class="ext-live-row ${last.ok ? 'is-ok' : 'is-err'} is-idle"><span class="ext-live-ico">${last.ok ? '✓' : '✕'}</span><span class="ext-live-title">🧠 ${esc(last.title)}</span><span class="ext-live-state">${last.ok ? '완료' : esc(last.error)}${more > 0 ? ` · 외 ${more}건` : ''}</span><span class="ext-live-time">${secs(last.ms)} · ${ago(age)}</span>${apply}</div>`;
        };
        // Repaints only the panel, once a second while something runs; the rest of the app is left alone.
        const bindAiLive = (activity, getRoot, esc) => {
            let timer = null;
            const paint = () => {
                const node = getRoot()?.querySelector?.('[data-ext-live="ai"]');
                if (node) {
                    const snap = activity.snapshot();
                    node.innerHTML = aiLiveHtml(snap, esc);
                    node.className = `ext-app-live${snap.active.length ? ' is-run' : ' is-idle'}`;
                }
                if (activity.busy() && !timer) timer = setInterval(paint, 1000);
                if (!activity.busy() && timer) { clearInterval(timer); timer = null; }
            };
            const unsub = activity.subscribe(paint);
            paint();
            return () => { unsub(); if (timer) clearInterval(timer); timer = null; };
        };
        const aiActivityByExt = new Map();
        const aiActivityOf = (extId) => {
            const k = String(extId || '');
            if (!aiActivityByExt.has(k)) aiActivityByExt.set(k, createAiActivity());
            return aiActivityByExt.get(k);
        };

        const AppOverlay = {
            async render(rec, overlayEl, ctx, preferredTab = '') {
                const app = rec.app;
                const view = app.render ? (await app.render(ctx) || {}) : {};
                const tabs = Array.isArray(view.tabs) ? view.tabs.filter(t => t && t.id) : [];
                const badges = Array.isArray(view.headerBadges) ? view.headerBadges.filter(Boolean) : [];
                const activeTabId = tabs.find(t => t.id === preferredTab)?.id || tabs[0]?.id || '';
                const body = tabs.length
                    ? String(tabs.find(t => t.id === activeTabId)?.html || '')
                    : String(view.bodyHtml || '<div class="ext-app-card">표시할 데이터가 없습니다.</div>');
                const scrollMemo = AppShellKit.memoScroll(overlayEl);
                const liveActivity = aiActivityOf(rec.manifest.id);
                const liveSnap = liveActivity.snapshot();
                liveActivity.clearStale();
                const pendingConfirm = activeAppOverlays.get(rec.manifest.id)?.confirm || null;
                const hasSettings = Boolean(app.settingsPage) && rec.manifest.settings.length > 0;
                const settingsOpen = hasSettings && Boolean(activeAppOverlays.get(rec.manifest.id)?.settingsOpen);
                const pageBody = settingsOpen ? AppShellKit.settingsPageHtml(rec.manifest.settings, resolveSettings(rec), escapeHtml) : body;
                overlayEl.innerHTML = `
                    <style>${LIBRA_APP_SHELL_CSS}</style>
                    <div class="ext-app-win" style="--ext-accent:${escapeHtml(app.accent)}" data-ext-app-win="${escapeHtml(app.id)}">
                        <div class="ext-app-hdr">
                            <div class="ext-app-titlewrap">
                                <div class="ext-app-icon">${escapeHtml(app.icon)}</div>
                                <div><div class="ext-app-title">${escapeHtml(view.title || app.title)}</div>${app.subtitle ? `<div class="ext-app-sub">${escapeHtml(app.subtitle)}</div>` : ''}</div>
                            </div>
                            <div class="ext-app-hdr-actions">
                                ${settingsOpen ? '' : AppShellKit.headerActionsHtml(view, escapeHtml)}
                                ${AppShellKit.winButtonsHtml(hasSettings, settingsOpen)}
                            </div>
                        </div>
                        ${badges.length ? `<div class="ext-app-badges">${badges.map(b => `<span class="ext-app-badge">${escapeHtml(b)}</span>`).join('')}</div>` : ''}
                        <div class="ext-app-live${liveSnap.active.length ? ' is-run' : ' is-idle'}" data-ext-live="ai">${aiLiveHtml(liveSnap, escapeHtml)}</div>
                        ${tabs.length && !settingsOpen ? `<div class="ext-app-tabs">${tabs.map(t => `<button type="button" class="ext-app-tab${t.id === activeTabId ? ' is-active' : ''}" data-ext-tab="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`).join('')}</div>` : ''}
                        <div class="ext-app-body${view.flush && !settingsOpen ? ' is-flush' : ''}" data-ext-scroll="${settingsOpen ? '@settings' : `@body:${escapeHtml(activeTabId)}`}">${pageBody}</div>
                        ${view.footerHtml ? `<div class="ext-app-footer">${view.footerHtml}</div>` : ''}
                        <div class="ext-app-toast" data-ext-toast="1"></div>
                        <div class="ext-app-confirm${pendingConfirm ? ' is-on' : ''}" data-ext-confirm-box="1">${AppShellKit.confirmHtml(pendingConfirm, escapeHtml)}</div>
                    </div>`;
                AppShellKit.restoreScroll(overlayEl, scrollMemo);
                const state = activeAppOverlays.get(rec.manifest.id);
                if (state) state.activeTabId = activeTabId;
                return { view, tabs, badges, activeTabId };
            },
            async open(rec, ctx) {
                const doc = getRootDoc();
                if (!doc || typeof doc.createElement !== 'function' || !doc.body) {
                    const view = rec.app.render ? (await rec.app.render(ctx) || {}) : {};
                    const tabs = Array.isArray(view.tabs) ? view.tabs.filter(t => t && t.id) : [];
                    return { ok: true, headless: true, id: rec.app.id, extensionId: rec.manifest.id, title: view.title || rec.app.title, tabs: tabs.map(t => ({ id: t.id, label: t.label })), headerBadges: Array.isArray(view.headerBadges) ? view.headerBadges : [], bodyHtml: tabs[0]?.html || view.bodyHtml || '' };
                }
                closeUiApp(rec.manifest.id);
                LibraGUI.close({ keepContainer: true });
                const overlayEl = doc.createElement('div');
                overlayEl.id = `libra-ext-app-${rec.manifest.id.replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
                overlayEl.className = 'libra-ext-app-overlay';
                const overlayState = () => activeAppOverlays.get(rec.manifest.id);
                const toast = (msg) => {
                    const node = overlayEl.querySelector?.('[data-ext-toast="1"]');
                    if (!node) return;
                    node.textContent = String(msg || '');
                    node.classList?.add?.('is-on');
                    setTimeout(() => node.classList?.remove?.('is-on'), 2600);
                };
                // The pending confirmation is painted into its box in place, so values typed into forms survive.
                const paintConfirm = async () => {
                    const st = overlayState();
                    const box = overlayEl.querySelector?.('[data-ext-confirm-box="1"]');
                    if (!box) { if (st) await AppOverlay.render(rec, overlayEl, ctx, st.activeTabId || ''); return; }
                    box.innerHTML = AppShellKit.confirmHtml(st?.confirm, escapeHtml);
                    box.classList?.toggle?.('is-on', Boolean(st?.confirm));
                    if (st?.confirm) { try { box.querySelector?.('[data-ext-confirm-cancel]')?.focus?.(); } catch (_) {} }
                };
                const escHandler = (ev) => {
                    if (ev?.key !== 'Escape') return;
                    const st = overlayState();
                    if (st?.confirm) { st.confirm = null; void paintConfirm(); return; }
                    closeUiApp(rec.manifest.id);
                };
                try { doc.addEventListener?.('keydown', escHandler, true); } catch (_) {}
                activeAppOverlays.set(rec.manifest.id, { overlay: overlayEl, escHandler, ctx, activeTabId: '', confirm: null, busy: new Set(), settingsOpen: ctx?.tab === '@settings' && Boolean(rec.app?.settingsPage), unbindLive: bindAiLive(aiActivityOf(rec.manifest.id), () => overlayEl, escapeHtml) });
                const runAction = async (actionName, payload) => {
                    try {
                        const res = await dispatchUiAction(rec.manifest.id, actionName, payload, ctx);
                        if (res?.refresh !== false && overlayState()) await AppOverlay.render(rec, overlayEl, ctx, overlayState()?.activeTabId || '');
                        if (res?.toast) toast(res.toast);
                    } catch (err) {
                        toast(`오류: ${err?.message || err}`);
                    }
                };
                // While an action runs, clicking the same button again does nothing (no second AI call).
                const runGuarded = async (actionName, payload, key, node) => {
                    const st = overlayState();
                    if (!st) return;
                    if (st.busy.has(key)) { toast('이미 처리 중입니다. 잠시만 기다려 주세요.'); return; }
                    st.busy.add(key);
                    AppShellKit.markBusy(node, true);
                    try { await runAction(actionName, payload); } finally { st.busy.delete(key); AppShellKit.markBusy(node, false); }
                };
                overlayEl.addEventListener?.('click', async (event) => {
                    const t = event?.target;
                    if (t === overlayEl) { closeUiApp(rec.manifest.id); return; }
                    const st = overlayState();
                    if (t?.closest?.('[data-ext-confirm-ok]')) {
                        const pending = st?.confirm || null;
                        if (st) st.confirm = null;
                        await paintConfirm();
                        if (pending) await runGuarded(pending.action, pending.payload, pending.key, null);
                        return;
                    }
                    if (t?.closest?.('[data-ext-confirm-cancel]') || (st?.confirm && t?.closest?.('[data-ext-confirm-box]') && !t?.closest?.('.ext-app-confirm-card'))) {
                        if (st) st.confirm = null;
                        await paintConfirm();
                        return;
                    }
                    const win = t?.closest?.('[data-ext-win-action]')?.getAttribute?.('data-ext-win-action') || t?.getAttribute?.('data-ext-win-action') || '';
                    if (win === 'close') { closeUiApp(rec.manifest.id); return; }
                    if (win === 'refresh') { await AppOverlay.render(rec, overlayEl, ctx, st?.activeTabId || ''); return; }
                    if (win === 'settings') {
                        if (st) { st.settingsOpen = !st.settingsOpen; st.confirm = null; }
                        await AppOverlay.render(rec, overlayEl, ctx, st?.activeTabId || '');
                        return;
                    }
                    if (win === 'open-main') { closeUiApp(rec.manifest.id); await LibraGUI.open({ page: 'extensions' }); return; }
                    const tab = t?.closest?.('[data-ext-tab]')?.getAttribute?.('data-ext-tab') || t?.getAttribute?.('data-ext-tab') || '';
                    if (tab) { await AppOverlay.render(rec, overlayEl, ctx, tab); return; }
                    const actionNode = t?.closest?.('[data-ext-action]') || (t?.getAttribute?.('data-ext-action') ? t : null);
                    const actionName = actionNode?.getAttribute?.('data-ext-action') || '';
                    if (!actionName) return;
                    const payload = AppShellKit.collectPayload(actionNode, actionNode?.closest?.('[data-ext-form]') || overlayEl);
                    const key = AppShellKit.actionKey(actionName, actionNode);
                    const confirmMessage = actionNode?.getAttribute?.('data-ext-confirm') || '';
                    if (confirmMessage && st) {
                        st.confirm = { action: actionName, payload, key, message: confirmMessage, label: actionNode?.getAttribute?.('data-ext-confirm-label') || '' };
                        await paintConfirm();
                        return;
                    }
                    await runGuarded(actionName, payload, key, actionNode);
                });
                // Controls marked data-ext-change="action" commit on change (sliders, selects, switches).
                overlayEl.addEventListener?.('change', async (event) => {
                    const t = event?.target;
                    // Controls on the built-in settings page save straight to the extension's settings.
                    const setKey = t?.closest?.('[data-ext-setting]')?.getAttribute?.('data-ext-setting') || '';
                    if (setKey) {
                        const field = rec.manifest.settings.find(f => f.key === setKey);
                        if (!field) return;
                        const res = AppShellKit.settingValueFrom(field, t);
                        if (res.ok) await updateSettings(rec.manifest.id, { [setKey]: res.value });
                        if (overlayState()) await AppOverlay.render(rec, overlayEl, ctx, overlayState()?.activeTabId || '');
                        toast(res.ok ? `⚙ ${field.label || field.key}: 저장했습니다.` : `⚠️ ${field.label || field.key}: ${res.error}`);
                        return;
                    }
                    const node = t?.closest?.('[data-ext-change]');
                    const actionName = node?.getAttribute?.('data-ext-change') || '';
                    if (!actionName) return;
                    const payload = AppShellKit.collectPayload(node, node?.closest?.('[data-ext-form]') || null);
                    payload.value = t?.type === 'checkbox' ? Boolean(t.checked) : t?.value;
                    await runAction(actionName, payload);
                });
                // Range inputs inside a gauge repaint the bar, number and state label while dragging.
                overlayEl.addEventListener?.('input', (event) => AppShellKit.paintFromInput(event?.target));
                doc.body.appendChild(overlayEl);
                const rendered = await AppOverlay.render(rec, overlayEl, ctx, ctx?.tab || '');
                try { await getLibraApiBridge()?.showContainer?.('fullscreen'); } catch (_) {}
                return { ok: true, id: rec.app.id, extensionId: rec.manifest.id, overlayId: overlayEl.id, title: rendered.view?.title || rec.app.title, tabs: rendered.tabs.map(t => ({ id: t.id, label: t.label })), headerBadges: rendered.badges, html: overlayEl.innerHTML };
            }
        };

        const collectUiSlots = async (slotName = 'quick-control', context = {}) => {
            const out = [];
            for (const rec of activeRecords()) {
                for (const slot of rec.slots) {
                    if (slot.slot !== slotName) continue;
                    try {
                        const html = String(await withTimeout(slot.render(context), 900, 'slot_timeout') || '').trim();
                        if (html) out.push({ extensionId: rec.manifest.id, id: slot.id, title: slot.title, html, slot: slotName });
                    } catch (_) {}
                }
            }
            return out;
        };

        const describe = (rec) => ({
            id: rec.manifest.id,
            name: rec.manifest.name,
            version: rec.manifest.version,
            description: rec.manifest.description,
            transport: rec.transport,
            pluginName: rec.pluginName,
            enabled: isEnabled(rec.manifest.id),
            capabilities: [...rec.manifest.capabilities],
            capabilityLabels: rec.manifest.capabilities.map(c => CAPABILITY_LABELS[c] || c),
            hasApp: Boolean(rec.transport === 'link' ? rec.manifest.app : rec.app),
            settingsSchema: rec.manifest.settings.map(f => ({ ...f })),
            settings: resolveSettings(rec),
            status: { ...rec.status },
            ledger: rec.ledger.slice(-6)
        });

        const setEnabled = async (extId, enabled) => {
            const id = String(extId || '').trim();
            const disabled = { ...(CORE_CONFIG.extensions.disabled || {}) };
            if (enabled) delete disabled[id];
            else disabled[id] = true;
            await ConfigStore.update({ extensions: { disabled } });
            CORE_CONFIG.extensions.disabled = disabled;
            const rec = records.get(id);
            if (rec?.transport === 'link') LinkBridge.emit(rec.pluginName, 'enabled.changed', { enabled: !!enabled });
            notifyChange('enabled', id);
            return isEnabled(id);
        };

        const bootPending = async () => {
            const q = typeof globalThis !== 'undefined' && Array.isArray(globalThis.LIBRA_ExtensionQueue) ? globalThis.LIBRA_ExtensionQueue : [];
            while (q.length > 0) {
                const item = q.shift();
                try {
                    if (Array.isArray(item)) await define(item[0], item[1]);
                    else if (item && item.manifest) await define(item.manifest, item.factory);
                } catch (err) {
                    console.warn('[LIBRA] Extension boot failed:', err?.message || err);
                }
            }
        };

        const cleanupAll = async (options = {}) => {
            closeUiApp('');
            const ids = sortedRecords().map(r => r.manifest.id).reverse();
            for (const id of ids) await unregister(id, options?.reason || 'kernel-cleanup');
            await flushExtensionStorage(null);
            services.clear();
            memoryTagCache.clear();
            settingsValues.clear();
            changeListeners.clear();
            return ids.length;
        };

        const exportAllScopedData = async (scopeId, options = {}) => {
            const targetScope = String(scopeId || 'global').trim() || 'global';
            const extensions = {};
            for (const rec of sortedRecords()) {
                const extId = rec.manifest.id;
                let scoped = {};
                if (rec.manifest.capabilities.includes('storage:scoped')) {
                    try {
                        if (rec.transport === 'link') {
                            const res = await LinkBridge.request(rec.pluginName, 'storage.exportScope', [targetScope], 6000);
                            scoped = res?.entries && typeof res.entries === 'object' ? res.entries : {};
                        } else if (rec.scopedStorage?.exportScope) {
                            scoped = await rec.scopedStorage.exportScope(targetScope);
                        }
                    } catch (_) {}
                }
                const hasScoped = scoped && typeof scoped === 'object' && Object.keys(scoped).length > 0;
                if (!hasScoped && options?.includeSettings !== true) continue;
                extensions[extId] = {
                    name: rec.manifest.name,
                    pluginName: rec.pluginName || '',
                    version: rec.manifest.version,
                    scoped: safeClone(scoped || {}),
                    ...(options?.includeSettings === true ? { settings: resolveSettings(rec) } : {})
                };
            }
            return { scopeId: targetScope, extensions };
        };

        const importAllScopedData = async (scopeId, extBundle = {}, mode = 'restore', options = {}) => {
            const targetScope = String(scopeId || 'global').trim() || 'global';
            const src = extBundle && typeof extBundle === 'object' ? extBundle : {};
            let restoredExtensions = 0;
            let restoredKeys = 0;
            const skipped = [];
            for (const [extId, pack] of Object.entries(src)) {
                const rec = records.get(extId);
                if (!rec) {
                    skipped.push({ id: extId, reason: 'not_loaded' });
                    if (options?.applySettings === true && pack?.settings && typeof pack.settings === 'object') {
                        await writeStorageJson(settingsStorageKey(extId), pack.settings).catch(() => false);
                    }
                    continue;
                }
                let wroteHere = false;
                if (pack?.scoped && typeof pack.scoped === 'object' && rec.manifest.capabilities.includes('storage:scoped')) {
                    try {
                        if (rec.transport === 'link') {
                            const res = await LinkBridge.request(rec.pluginName, 'storage.importScope', [targetScope, toTransferable(pack.scoped), mode], 8000);
                            restoredKeys += Number(res?.written || 0);
                            wroteHere = true;
                        } else if (rec.scopedStorage?.importScope) {
                            const written = await rec.scopedStorage.importScope(targetScope, pack.scoped, mode);
                            restoredKeys += Number(written || 0);
                            if (typeof rec.hooks?.onChatCopied === 'function') {
                                await rec.hooks.onChatCopied({ scopeId: targetScope, sourceScopeId: '', reason: 'backup-restore' }).catch(() => {});
                            }
                            wroteHere = true;
                        }
                    } catch (err) {
                        skipped.push({ id: extId, reason: String(err?.message || err || 'import_failed') });
                    }
                }
                if (options?.applySettings === true && pack?.settings && typeof pack.settings === 'object') {
                    await updateSettings(extId, pack.settings).catch(() => {});
                    wroteHere = true;
                }
                if (wroteHere) restoredExtensions += 1;
            }
            if (restoredExtensions > 0) notifyChange('backup-import', '');
            return { ok: true, scopeId: targetScope, restoredExtensions, restoredKeys, skipped };
        };

        const exportGlobalBackup = async (options = {}) => {
            const coreConfig = safeClone(CORE_CONFIG);
            if (options?.includeSecrets !== true) {
                if (coreConfig.llm) coreConfig.llm.key = '';
                if (coreConfig.auxLlm) coreConfig.auxLlm.key = '';
                if (coreConfig.embed) coreConfig.embed.key = '';
            }
            const extensions = {};
            for (const rec of sortedRecords()) {
                const extId = rec.manifest.id;
                let globalData = {};
                if (rec.manifest.capabilities.includes('storage:scoped')) {
                    try {
                        if (rec.transport === 'link') {
                            const res = await LinkBridge.request(rec.pluginName, 'storage.exportScope', ['global'], 6000);
                            globalData = res?.entries && typeof res.entries === 'object' ? res.entries : {};
                        } else if (rec.scopedStorage?.exportScope) {
                            globalData = await rec.scopedStorage.exportScope('global');
                        }
                    } catch (_) {}
                }
                extensions[extId] = {
                    name: rec.manifest.name,
                    pluginName: rec.pluginName || '',
                    version: rec.manifest.version,
                    enabled: isEnabled(extId),
                    settings: resolveSettings(rec),
                    global: safeClone(globalData || {})
                };
            }
            try {
                const st = getStorageBridge();
                const allKeys = await st?.keys?.();
                for (const fk of (Array.isArray(allKeys) ? allKeys : [])) {
                    const s = String(fk || '');
                    if (!s.startsWith(EXT_SETTINGS_STORAGE_PREFIX)) continue;
                    const extId = s.slice(EXT_SETTINGS_STORAGE_PREFIX.length);
                    if (!extId || extensions[extId]) continue;
                    const stored = await readStorageJson(s).catch(() => null);
                    if (stored && typeof stored === 'object') {
                        extensions[extId] = {
                            name: extId,
                            pluginName: '',
                            version: '',
                            enabled: isEnabled(extId),
                            settings: safeClone(stored),
                            global: {}
                        };
                    }
                }
            } catch (_) {}
            return {
                schema: 'libra.settings.backup.v1',
                coreVersion: LIBRA_CORE_VERSION,
                exportedAt: new Date().toISOString(),
                includesSecrets: options?.includeSecrets === true,
                coreConfig,
                extensions
            };
        };

        const importGlobalBackup = async (rawInput, options = {}) => {
            const payload = typeof rawInput === 'string' ? JSON.parse(rawInput) : rawInput;
            if (!payload || payload.schema !== 'libra.settings.backup.v1') {
                throw new Error('올바른 LIBRA 전역 설정 백업(libra.settings.backup.v1) 형식이 아닙니다.');
            }
            if (payload.coreConfig && typeof payload.coreConfig === 'object') {
                const patch = safeClone(payload.coreConfig);
                if (patch.llm && !String(patch.llm.key || '').trim() && CORE_CONFIG.llm?.key) patch.llm.key = CORE_CONFIG.llm.key;
                if (patch.auxLlm && !String(patch.auxLlm.key || '').trim() && CORE_CONFIG.auxLlm?.key) patch.auxLlm.key = CORE_CONFIG.auxLlm.key;
                if (patch.embed && !String(patch.embed.key || '').trim() && CORE_CONFIG.embed?.key) patch.embed.key = CORE_CONFIG.embed.key;
                await ConfigStore.update(patch);
            }
            const extMap = payload.extensions && typeof payload.extensions === 'object' ? payload.extensions : {};
            let restoredExtensions = 0;
            let restoredGlobalKeys = 0;
            const skipped = [];
            for (const [extId, pack] of Object.entries(extMap)) {
                if (typeof pack?.enabled === 'boolean') {
                    await setEnabled(extId, pack.enabled).catch(() => {});
                }
                const rec = records.get(extId);
                if (pack?.settings && typeof pack.settings === 'object') {
                    if (rec) await updateSettings(extId, pack.settings).catch(() => {});
                    else await writeStorageJson(settingsStorageKey(extId), pack.settings).catch(() => false);
                }
                const hasGlobal = pack?.global && typeof pack.global === 'object' && Object.keys(pack.global).length > 0;
                if (hasGlobal) {
                    if (rec && rec.manifest.capabilities.includes('storage:scoped')) {
                        try {
                            if (rec.transport === 'link') {
                                const res = await LinkBridge.request(rec.pluginName, 'storage.importScope', ['global', toTransferable(pack.global), 'restore'], 8000);
                                restoredGlobalKeys += Number(res?.written || 0);
                            } else if (rec.scopedStorage?.importScope) {
                                restoredGlobalKeys += Number(await rec.scopedStorage.importScope('global', pack.global, 'restore') || 0);
                            }
                        } catch (err) {
                            skipped.push({ id: extId, reason: String(err?.message || err || 'global_import_failed') });
                        }
                    } else if (!rec) {
                        skipped.push({ id: extId, reason: 'not_loaded' });
                    }
                }
                restoredExtensions += 1;
            }
            notifyChange('global-backup-import', '');
            return { ok: true, restoredExtensions, restoredGlobalKeys, skipped };
        };

        const listDockButtons = () => {
            const out = [];
            for (const rec of activeRecords()) {
                if (!rec.dockButtons || !rec.dockButtons.size) continue;
                for (const entry of rec.dockButtons.values()) {
                    const m = entry.meta || {};
                    out.push({
                        key: `${rec.manifest.id}:${m.id}`,
                        extId: rec.manifest.id,
                        extName: rec.manifest.name || rec.manifest.id,
                        pluginName: rec.pluginName || '',
                        id: m.id,
                        label: m.label,
                        shortLabel: m.shortLabel,
                        icon: m.icon,
                        placement: m.placement,
                        category: m.category,
                        order: Number.isFinite(Number(m.order)) ? Number(m.order) : 50,
                        badge: m.badge || '',
                        active: Boolean(m.active),
                        title: m.title || m.label
                    });
                }
            }
            out.sort((a, b) => (a.order - b.order) || a.extName.localeCompare(b.extName) || a.id.localeCompare(b.id));
            return out;
        };

        const invokeDockButton = async (extId, buttonId, ctx = {}) => {
            const rec = records.get(String(extId || '').trim());
            if (!rec) return { ok: false, reason: 'extension_not_found' };
            if (!isEnabled(rec.manifest.id)) return { ok: false, reason: 'extension_disabled' };
            const bid = String(buttonId || '').trim();
            const entry = rec.dockButtons?.get(bid);
            if (!entry) return { ok: false, reason: 'dock_button_not_found' };
            if (rec.transport === 'link') {
                return LinkBridge.request(rec.pluginName, 'dock.invoke', [bid, toTransferable(ctx)], 15000);
            }
            if (typeof entry.onClick === 'function') {
                const res = await entry.onClick(ctx || {});
                return res === undefined ? { ok: true } : res;
            }
            return { ok: true };
        };

        return Object.freeze({
            apiVersion: '3.0',
            CAPABILITY_LABELS,
            define,
            registerLink,
            unregister,
            bootPending,
            handleLinkCall,
            markDisconnected,
            findByPluginName,
            listLinkedPlugins,
            registerService,
            getService,
            hasService,
            listServices: () => Array.from(services.keys()),
            getHookDepth: inFlightExtensionCalls,
            isExtensionCallRequest,
            collectPromptContributions,
            dispatchTurnsAnalyzed,
            broadcastLifecycle,
            collectUiSlots,
            listUiApps,
            listUiAppsSync,
            listDockButtons,
            invokeDockButton,
            openUiApp,
            closeUiApp,
            dispatchUiAction,
            selfCheck,
            isEnabled,
            setEnabled,
            getSettings: (extId) => resolveSettings(records.get(String(extId || '').trim())),
            updateSettings,
            getLedger: (extId = '') => (extId ? (records.get(extId)?.ledger || []).slice() : Object.fromEntries([...records.values()].map(r => [r.manifest.id, r.ledger.slice()]))),
            get: (extId) => { const rec = records.get(String(extId || '').trim()); return rec ? describe(rec) : null; },
            list: () => sortedRecords().map(describe),
            subscribe: (fn) => { if (typeof fn === 'function') changeListeners.add(fn); return () => changeListeners.delete(fn); },
            exportAllScopedData,
            importAllScopedData,
            exportGlobalBackup,
            importGlobalBackup,
            flushStorage: () => flushExtensionStorage(null),
            cleanupAll
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [CORE] LibraLink bridge — IPC server for independent extension plugins
    //   channel  : 'libra-link'
    //   envelope : { p:'libra-link', v:1, t:'req'|'res'|'evt', id, m, a, ok, r, e, from }
    // RisuAI v3 delivers channel messages only between plugins that list each other in
    // //@allowed-ipc, so the sender name in the listener metadata is trustworthy.
    // ══════════════════════════════════════════════════════════════
    const LinkBridge = (() => {
        const pending = new Map();
        let started = false;
        let seq = 0;
        let listenerFn = null;

        const api = () => getLibraApiBridge();
        const nextId = () => `core-${Date.now().toString(36)}-${(++seq).toString(36)}`;
        const isEnvelope = (msg) => Boolean(msg && typeof msg === 'object' && msg.p === 'libra-link' && Number(msg.v) === LIBRA_LINK_PROTOCOL);
        const serializeError = (err) => ({
            message: String(err?.message || err || 'error').slice(0, 500),
            code: String(err?.code || 'LINK_ERROR')
        });

        const post = (target, msg) => {
            const name = String(target || '').trim();
            if (!name) return false;
            try {
                const res = api()?.postPluginChannelMessage?.(name, LIBRA_LINK_CHANNEL, { p: 'libra-link', v: LIBRA_LINK_PROTOCOL, from: LIBRA_CORE_PLUGIN_NAME, ...msg });
                if (res && typeof res.catch === 'function') res.catch(() => {});
                return true;
            } catch (_) {
                return false;
            }
        };

        const request = (pluginName, method, args = [], timeoutMs = 5000) => new Promise((resolve, reject) => {
            if (!started) {
                reject(new LIBRAError('LibraLink bridge is not running', 'LINK_STOPPED'));
                return;
            }
            const id = nextId();
            const timer = setTimeout(() => {
                pending.delete(id);
                reject(new LIBRAError(`LibraLink timeout: ${pluginName}.${method}`, 'LINK_TIMEOUT'));
            }, Math.max(200, Number(timeoutMs) || 5000));
            pending.set(id, { resolve, reject, timer, plugin: String(pluginName || '') });
            if (!post(pluginName, { t: 'req', id, m: String(method || ''), a: toTransferable(Array.isArray(args) ? args : [args]) || [] })) {
                clearTimeout(timer);
                pending.delete(id);
                reject(new LIBRAError(`LibraLink post failed: ${pluginName}`, 'LINK_POST_FAILED'));
            }
        });

        const emit = (pluginName, event, payload = {}) => post(pluginName, { t: 'evt', m: String(event || ''), a: [toTransferable(payload)] });

        const respond = (target, id, ok, value) => post(target, ok
            ? { t: 'res', id, ok: true, r: toTransferable(value) }
            : { t: 'res', id, ok: false, e: serializeError(value) });

        const handleRequest = async (sender, msg) => {
            const method = String(msg.m || '');
            const args = Array.isArray(msg.a) ? msg.a : [];
            try {
                if (method === 'ping') {
                    respond(sender, msg.id, true, { pong: true, coreVersion: LIBRA_CORE_VERSION, protocol: LIBRA_LINK_PROTOCOL, at: Date.now() });
                    return;
                }
                if (method === 'register') {
                    const result = await ExtensionKernel.registerLink(sender, args[0] || {});
                    respond(sender, msg.id, true, result);
                    return;
                }
                const result = await ExtensionKernel.handleLinkCall(sender, method, args);
                respond(sender, msg.id, true, result);
            } catch (err) {
                respond(sender, msg.id, false, err);
            }
        };

        const handleEvent = (sender, msg) => {
            const event = String(msg.m || '');
            if (event === 'goodbye') {
                ExtensionKernel.markDisconnected(sender, 'goodbye');
                return;
            }
            if (event === 'heartbeat') {
                const rec = ExtensionKernel.findByPluginName(sender);
                if (rec) rec.status.lastSeen = Date.now();
            }
        };

        const onMessage = (message, meta = {}) => {
            if (!isEnvelope(message)) return;
            const sender = String(meta?.sender || message.from || '').trim();
            if (!sender || sender === LIBRA_CORE_PLUGIN_NAME) return;
            if (message.t === 'res') {
                const entry = pending.get(String(message.id || ''));
                if (!entry || (entry.plugin && entry.plugin !== sender)) return;
                pending.delete(String(message.id));
                clearTimeout(entry.timer);
                if (message.ok) entry.resolve(message.r);
                else entry.reject(new LIBRAError(String(message.e?.message || 'remote_error'), String(message.e?.code || 'LINK_REMOTE_ERROR')));
                return;
            }
            if (message.t === 'req') {
                void handleRequest(sender, message);
                return;
            }
            if (message.t === 'evt') handleEvent(sender, message);
        };

        const announceReady = async () => {
            const known = new Set([...LIBRA_IPC_ALLOWED_PLUGINS, ...(CORE_CONFIG.extensions.customIpcAllow || [])]);
            try {
                (await ExtensionKernel.listLinkedPlugins()).forEach(e => known.add(e.pluginName));
            } catch (_) {}
            known.forEach((name) => emit(name, 'core.ready', { coreVersion: LIBRA_CORE_VERSION, protocol: LIBRA_LINK_PROTOCOL, at: Date.now() }));
            return known.size;
        };

        const start = async () => {
            if (started) return true;
            const bridge = api();
            if (typeof bridge?.addPluginChannelListener !== 'function') return false;
            listenerFn = (message, meta) => {
                try { onMessage(message, meta); } catch (err) { console.warn('[LIBRA] LibraLink handler error:', err?.message || err); }
            };
            try {
                await bridge.addPluginChannelListener(LIBRA_LINK_CHANNEL, listenerFn);
            } catch (err) {
                console.warn('[LIBRA] LibraLink listener failed:', err?.message || err);
                return false;
            }
            started = true;
            void announceReady();
            return true;
        };

        const stop = async (reason = 'core-unload') => {
            if (!started) return;
            const linked = ExtensionKernel.list().filter(e => e.transport === 'link').map(e => e.pluginName);
            linked.forEach(name => emit(name, 'core.unload', { reason }));
            started = false;
            pending.forEach((entry) => {
                clearTimeout(entry.timer);
                entry.reject(new LIBRAError('LibraLink bridge stopped', 'LINK_STOPPED'));
            });
            pending.clear();
            const bridge = api();
            try {
                if (typeof bridge?.removePluginChannelListener === 'function') await bridge.removePluginChannelListener(LIBRA_LINK_CHANNEL, listenerFn);
                else if (typeof bridge?.unregisterPluginChannelListener === 'function') await bridge.unregisterPluginChannelListener(LIBRA_LINK_CHANNEL, listenerFn);
            } catch (_) {}
            listenerFn = null;
        };

        const broadcast = (event, payload = {}) => {
            ExtensionKernel.list().filter(e => e.transport === 'link').forEach(e => emit(e.pluginName, event, payload));
        };

        return Object.freeze({
            start,
            stop,
            request,
            emit,
            broadcast,
            announceReady,
            isRunning: () => started,
            pendingCount: () => pending.size,
            _onMessage: onMessage
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [CORE] Extension Installer — GitHub registry → RisuAI plugin database
    //   registry.json (repo root) lists every official extension plugin. Installing writes a
    //   RisuAI v3 plugin record through setDatabase({ plugins }) (dbWrite, the host asks the
    //   user per plugin) and then reloads plugins. A manual fallback (download / raw link) is
    //   always offered when the host refuses database writes.
    // ══════════════════════════════════════════════════════════════
    const BUILTIN_REGISTRY = Object.freeze({
        schema: 1,
        updatedAt: '2026-12-06',
        core: { pluginName: LIBRA_CORE_PLUGIN_NAME, name: 'LIBRA World Manager', version: LIBRA_CORE_VERSION, path: 'LIBRA_World_Manager.js' },
        extensions: [
            {
                id: 'libra.entity.core', pluginName: 'libra_entity_core', name: 'Entity Core', version: '2.2.2',
                path: 'extensions/libra_entity_core.js', icon: '👥', category: 'world', status: 'stable', tier: 'core', recommended: true,
                description: '인물 연속성·채팅 판독 통합 계층. 인물 상태·동기·말투·관계와 6대 판독 도메인(기억·몸/수면·세계·정사·연애·화술)·게이지·카드를 추적하고, 선택하면 AI 연결로 인물 프로필을 분석합니다.',
                capabilities: ['memory:read', 'memory:query', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ipc:send', 'ipc:receive', 'ui:slot']
            },
            {
                id: 'libra.story.author', pluginName: 'libra_story_author_core', name: 'Story Author', version: '2.1.2',
                path: 'extensions/libra_story_author_core.js', icon: '✍️', category: 'narrative', status: 'stable', tier: 'core', recommended: true,
                description: '서사 원장·스토리 작가·감독 계층. 턴 패킷으로 갈등·인과·떡밥을 기록하고 AI 연결로 다음 비트와 연출을 계획합니다.',
                capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.world.core', pluginName: 'libra_world_core', name: 'World Core', version: '2.1.2',
                path: 'extensions/libra_world_core.js', icon: '🌍', category: 'world', status: 'stable', tier: 'core', recommended: true,
                description: '세계관 연속성 계층. 지역·세계 규칙·세력·기한 압력을 추적하고, 선택하면 AI 연결로 세계 코덱스를 정리합니다.',
                capabilities: ['memory:read', 'prompt:archive', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.theme.studio', pluginName: 'libra_theme_studio', name: 'Theme Studio', version: '1.0.2',
                path: 'extensions/libra_theme_studio.js', icon: '🎨', category: 'ui', status: 'stable', recommended: false,
                description: 'RisuStand 기반 테마·레이아웃·스텔스 스튜디오. 10종 프리셋(공홈 위장·EPUB·다크), 캡슐 입력창, 외출용 에셋 가리기, 플로팅 미니 바, 깜빡임 완화를 제공합니다.',
                capabilities: ['ui:slot']
            },
            {
                id: 'libra.lore.reranker', pluginName: 'libra_lore_reranker', name: 'Lore Reranker', version: '1.1.0',
                path: 'extensions/libra_lore_reranker.js', icon: '📚', category: 'utility', status: 'stable', recommended: false,
                description: 'AI를 부르지 않고 최근 대화와 맞는 로어만 골라 넣습니다. 상태창·OOC 태그 속 글자는 검색에서 빼고, 채팅마다 항상 넣거나 뺄 로어를 정할 수 있습니다.',
                capabilities: ['memory:read', 'prompt:live', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.ooc.assistant', pluginName: 'libra_ooc_assistant', name: 'OOC & @기억 도우미', version: '1.1.0',
                path: 'extensions/libra_ooc_assistant.js', icon: '💬', category: 'utility', status: 'stable', recommended: false,
                description: '본 채팅에 남기지 않고 OOC로 묻고 답합니다. @기억으로 장기기억을 찾아보고, 합의한 감독 지침을 고정해 다음 응답부터 AI에게 함께 보냅니다.',
                capabilities: ['memory:read', 'memory:query', 'prompt:live', 'llm:aux', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.output.guard', pluginName: 'libra_output_guard', name: 'Output Guard', version: '1.1.0',
                path: 'extensions/libra_output_guard.js', icon: '🛡️', category: 'utility', status: 'stable', recommended: false,
                description: 'AI를 부르지 않고 응답을 다듬습니다. 이름 뒤 조사, 새어 나온 비밀 표시, 첫머리의 대사 되풀이를 고치고, 같은 표현이 반복되면 다음 응답 때 AI에게 알립니다. 외국어 섞임과 번역투는 기록만 합니다.',
                capabilities: ['memory:read', 'prompt:live', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.input.writer', pluginName: 'libra_input_writer', name: 'Input Writer', version: '1.1.0',
                path: 'extensions/libra_input_writer.js', icon: '✏️', category: 'narrative', status: 'stable', recommended: false,
                description: '짧은 행동·대사 메모를 지금 장면의 문체와 기억에 맞는 입력문으로 다듬고, 고친 그대로 채팅에 보냅니다.',
                capabilities: ['memory:read', 'memory:query', 'llm:aux', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.persona.linker', pluginName: 'libra_persona_linker', name: 'Persona Linker', version: '1.1.0',
                path: 'extensions/libra_persona_linker.js', icon: '🪪', category: 'world', status: 'stable', recommended: false,
                description: '로어북과 LIBRA 장기기억을 바탕으로 {{user}} 페르소나를 만들고, 기억에 맞춰 관계와 현재 상태를 갱신해 지금 채팅에 연결합니다.',
                capabilities: ['memory:read', 'memory:query', 'prompt:archive', 'llm:aux', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.chat.journal', pluginName: 'libra_chat_journal', name: 'Chat Recovery Journal', version: '1.1.0',
                path: 'extensions/libra_chat_journal.js', icon: '🛡️', category: 'utility', status: 'stable', recommended: false,
                description: '채팅 스냅샷을 남겨 두었다가, 저장이 꼬여 채팅 끝부분이 잘리면 바로 알아채고 빠진 메시지를 되살립니다.',
                capabilities: ['memory:read', 'storage:scoped', 'ui:slot']
            },
            {
                id: 'libra.voice.director', pluginName: 'libra_voice_director', name: 'Voice Director TTS', version: '1.1.0',
                path: 'extensions/libra_voice_director.js', icon: '🎙️', category: 'media', status: 'stable', recommended: false,
                description: 'AI가 응답을 대사·속마음·서술로 나누고 화자와 감정을 정해, 인물마다 다른 목소리로 읽어 줍니다. 상태창 같은 보조 태그는 읽지 않습니다.',
                capabilities: ['memory:read', 'llm:aux', 'storage:scoped', 'ui:slot']
            }
        ]
    });

    const compareVersions = (a, b) => {
        const pa = String(a || '0').split(/[.-]/).map(n => parseInt(n, 10) || 0);
        const pb = String(b || '0').split(/[.-]/).map(n => parseInt(n, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
            const d = (pa[i] || 0) - (pb[i] || 0);
            if (d !== 0) return d > 0 ? 1 : -1;
        }
        return 0;
    };

    // Same directive grammar RisuAI uses when importing a plugin file.
    const parsePluginHeader = (script = '') => {
        const out = { name: '', displayName: '', api: '', version: '', updateURL: '', allowedIPC: [], args: {}, realArg: {}, argMeta: {}, customLink: [] };
        const head = String(script || '').slice(0, 65536);
        for (const rawLine of head.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line.startsWith('//@')) continue;
            const m = line.slice(3).match(/^(\S+)(?:\s+([\s\S]*))?$/);
            if (!m) continue;
            const directive = m[1].toLowerCase();
            const rest = String(m[2] || '').trim();
            if (directive === 'name' && !out.name) out.name = rest;
            else if (directive === 'display-name' && !out.displayName) out.displayName = rest;
            else if (directive === 'api' && !out.api) out.api = rest;
            else if (directive === 'version' && !out.version) out.version = rest;
            else if (directive === 'update-url' && !out.updateURL) out.updateURL = rest;
            else if (directive === 'allowed-ipc') rest.split(/[\s,]+/).filter(Boolean).forEach(n => { if (!out.allowedIPC.includes(n)) out.allowedIPC.push(n); });
            else if (directive === 'link') {
                const [link, ...hover] = rest.split(/\s+/);
                if (link) out.customLink.push({ link, hoverText: hover.join(' ') || undefined });
            } else if (directive === 'arg' || directive === 'risu-arg') {
                const am = rest.match(/^(\S+)\s+(int|string)(?:\s+([\s\S]*))?$/i);
                if (am) {
                    const key = am[1];
                    const type = am[2].toLowerCase();
                    out.args[key] = type;
                    out.realArg[key] = type === 'int' ? 0 : '';
                    const metaRaw = String(am[3] || '');
                    const meta = {};
                    for (const mm of metaRaw.matchAll(/\{\{(\w+)::([^}]*)\}\}/g)) meta[mm[1]] = mm[2];
                    if (Object.keys(meta).length) out.argMeta[key] = meta;
                }
            }
        }
        return out;
    };

    const Installer = (() => {
        let registryMemo = null;
        let registrySource = '';

        const fetchText = async (url, timeoutMs = 20000) => {
            const api = getLibraApiBridge();
            if (typeof api?.nativeFetch !== 'function') throw new LIBRAError('nativeFetch를 사용할 수 없습니다.', 'NO_NATIVE_FETCH');
            const res = await withTimeout(api.nativeFetch(url, { method: 'GET', headers: { Accept: 'application/json, text/plain, */*' } }), timeoutMs, 'fetch_timeout');
            const status = Number(res?.status || 0);
            if (status && (status < 200 || status >= 300)) throw new LIBRAError(`HTTP ${status} · ${url}`, 'HTTP_ERROR');
            if (typeof res?.text === 'function') return res.text();
            if (typeof res?.data === 'string') return res.data;
            return JSON.stringify(res?.data ?? '');
        };

        const normalizeEntry = (raw = {}, baseUrl = LIBRA_RAW_BASE, registryUrl = '') => {
            const cleanPath = String(raw.path || '').replace(/^\/+/, '').trim();
            const rawUrl = String(raw.url || '').trim();
            const resolvedBase = String(baseUrl || LIBRA_RAW_BASE).replace(/\/+$/, '');
            const downloadUrl = /^https?:\/\//i.test(rawUrl)
                ? rawUrl
                : (cleanPath ? `${resolvedBase}/${cleanPath}` : '');
            return {
                id: String(raw.id || raw.pluginName || '').trim(),
                pluginName: String(raw.pluginName || '').trim(),
                name: String(raw.name || raw.pluginName || '').trim(),
                version: String(raw.version || '0.0.0').trim(),
                path: cleanPath,
                downloadUrl,
                customRegistry: String(registryUrl || ''),
                icon: String(raw.icon || '🧩').trim(),
                category: String(raw.category || 'other').trim(),
                status: ['stable', 'beta', 'migrating', 'deprecated'].includes(raw.status) ? raw.status : 'stable',
                tier: String(raw.tier || '').trim(),
                recommended: raw.recommended === true,
                description: String(raw.description || '').trim(),
                capabilities: Array.isArray(raw.capabilities) ? raw.capabilities.map(String) : [],
                requiresCore: String(raw.requiresCore || '').trim()
            };
        };
        const normalizeRegistry = (raw, baseUrl = LIBRA_RAW_BASE, registryUrl = '') => {
            if (!raw || typeof raw !== 'object' || !Array.isArray(raw.extensions)) return null;
            return {
                schema: Number(raw.schema || 1),
                updatedAt: String(raw.updatedAt || ''),
                core: raw.core && typeof raw.core === 'object' ? { ...raw.core } : { ...BUILTIN_REGISTRY.core },
                extensions: raw.extensions.map(e => normalizeEntry(e, baseUrl, registryUrl)).filter(e => e.pluginName && (e.downloadUrl || e.path))
            };
        };

        const getRegistry = async (options = {}) => {
            if (registryMemo && options?.refresh !== true) return { registry: registryMemo, source: registrySource };
            try {
                const text = await fetchText(`${LIBRA_REGISTRY_URL}?t=${Date.now()}`, 12000);
                const reg = normalizeRegistry(JSON.parse(text));
                if (!reg) throw new LIBRAError('registry.json 형식이 올바르지 않습니다.', 'BAD_REGISTRY');
                registryMemo = reg;
                registrySource = 'github';
                await writeStorageJson(REGISTRY_CACHE_STORAGE_KEY, { at: Date.now(), registry: reg });
                return { registry: reg, source: 'github' };
            } catch (err) {
                const cached = await readStorageJson(REGISTRY_CACHE_STORAGE_KEY);
                const reg = normalizeRegistry(cached?.registry);
                if (reg) {
                    registryMemo = reg;
                    registrySource = 'cache';
                    return { registry: reg, source: 'cache', error: String(err?.message || err), cachedAt: cached.at };
                }
                registryMemo = normalizeRegistry(BUILTIN_REGISTRY);
                registrySource = 'builtin';
                return { registry: registryMemo, source: 'builtin', error: String(err?.message || err) };
            }
        };

        const readInstalledPlugins = async () => {
            const api = getLibraApiBridge();
            try {
                const db = await api?.getDatabase?.(['plugins']);
                const list = Array.isArray(db?.plugins) ? db.plugins : [];
                return list.filter(p => p && p.name);
            } catch (_) {
                return null;
            }
        };

        const installedState = async () => {
            const plugins = await readInstalledPlugins();
            const linked = ExtensionKernel.list().filter(e => e.transport === 'link');
            const byName = new Map();
            (plugins || []).forEach(p => byName.set(String(p.name), {
                installed: true,
                enabled: p.enabled !== false,
                version: String(p.versionOfPlugin || ''),
                displayName: String(p.displayName || p.name)
            }));
            linked.forEach(e => {
                const prev = byName.get(e.pluginName) || {};
                byName.set(e.pluginName, { installed: true, enabled: prev.enabled !== false, displayName: prev.displayName || e.name, ...prev, connected: true, extId: e.id, version: prev.version || e.version });
            });
            return { known: plugins !== null, byName };
        };

        const CUSTOM_IPC_BLOCK_RE = /\r?\n?\/\/ \[LIBRA Custom IPC\]\r?\n\/\/@allowed-ipc[^\r\n]*/g;
        const patchCoreScriptIpc = (script, customNames = []) => {
            const cleanNames = normalizeCustomIpcAllow(customNames);
            const stripped = String(script || '').replace(CUSTOM_IPC_BLOCK_RE, '');
            if (!cleanNames.length) return stripped;
            const eol = stripped.includes('\r\n') ? '\r\n' : '\n';
            const lines = stripped.split(/\r?\n/);
            let insertAfter = -1;
            for (let i = 0; i < Math.min(lines.length, 40); i += 1) {
                const tr = lines[i].trim();
                if (tr.startsWith('//@allowed-ipc')) insertAfter = i;
                else if (insertAfter < 0 && tr.startsWith('//@version')) insertAfter = i;
            }
            const customBlock = ['// [LIBRA Custom IPC]', `//@allowed-ipc ${cleanNames.join(' ')}`];
            if (insertAfter >= 0) lines.splice(insertAfter + 1, 0, ...customBlock);
            else lines.unshift(...customBlock);
            return lines.join(eol);
        };

        const syncCoreIpcHeader = async (options = {}) => {
            const api = getLibraApiBridge();
            const custom = normalizeCustomIpcAllow(CORE_CONFIG.extensions.customIpcAllow);
            const existing = await readInstalledPlugins();
            if (!existing) return { ok: false, reason: 'db_unreadable', allowed: custom };
            const coreIdx = existing.findIndex(p => p.name === LIBRA_CORE_PLUGIN_NAME);
            if (coreIdx < 0) return { ok: false, reason: 'core_not_in_db', allowed: custom };

            const nextScript = patchCoreScriptIpc(existing[coreIdx].script || '', custom);
            const nextHeader = parsePluginHeader(nextScript);
            const nextPlugins = existing.map((p, idx) => (idx === coreIdx ? {
                ...p,
                script: nextScript,
                allowedIPC: nextHeader.allowedIPC
            } : { ...p }));

            let granted = true;
            try {
                if (typeof api?.requestPluginPermission === 'function') granted = await api.requestPluginPermission('dbWrite');
            } catch (_) {
                granted = false;
            }
            if (!granted || typeof api?.setDatabase !== 'function') {
                return { ok: false, reason: 'db_write_denied', allowed: custom, manualLine: custom.length ? `//@allowed-ipc ${custom.join(' ')}` : '' };
            }
            try {
                await api.setDatabase({ plugins: nextPlugins });
            } catch (err) {
                return { ok: false, reason: String(err?.message || err), allowed: custom };
            }
            if (options?.reload !== false) {
                trackTimeout(() => { try { void getLibraApiBridge()?.loadPlugins?.(); } catch (_) {} }, Number(options?.reloadDelayMs ?? 600));
            }
            ActivityLog.complete(custom.length ? `외부 IPC 허용 목록 동기화 (${custom.length}건)` : '외부 IPC 허용 목록 초기화');
            return { ok: true, allowed: custom, reloading: options?.reload !== false };
        };

        const allowExternalIpc = async (pluginName, options = {}) => {
            const name = String(pluginName || '').trim();
            if (!name || !EXT_PLUGIN_NAME_RE.test(name)) throw new LIBRAError('올바른 플러그인 //@name 을 입력하세요 (영문/숫자/_/-/.).', 'BAD_PLUGIN_NAME');
            if (name === LIBRA_CORE_PLUGIN_NAME) throw new LIBRAError('LIBRA 본체 이름은 추가할 필요가 없습니다.', 'BAD_PLUGIN_NAME');
            const builtin = new Set(LIBRA_IPC_ALLOWED_PLUGINS);
            if (builtin.has(name)) return { ok: true, alreadyBuiltin: true, allowed: CORE_CONFIG.extensions.customIpcAllow.slice() };
            const next = normalizeCustomIpcAllow([...(CORE_CONFIG.extensions.customIpcAllow || []), name]);
            await ConfigStore.update({ extensions: { customIpcAllow: next } });
            return syncCoreIpcHeader(options);
        };

        const revokeExternalIpc = async (pluginName, options = {}) => {
            const name = String(pluginName || '').trim();
            const next = (CORE_CONFIG.extensions.customIpcAllow || []).filter(n => n !== name);
            await ConfigStore.update({ extensions: { customIpcAllow: next } });
            return syncCoreIpcHeader(options);
        };

        const listExternalCandidates = async () => {
            const plugins = (await readInstalledPlugins()) || [];
            const builtin = new Set([LIBRA_CORE_PLUGIN_NAME, ...LIBRA_IPC_ALLOWED_PLUGINS]);
            const allowedSet = new Set(CORE_CONFIG.extensions.customIpcAllow || []);
            const linkedSet = new Set(ExtensionKernel.list().filter(e => e.transport === 'link').map(e => e.pluginName));
            const coreRec = plugins.find(p => p.name === LIBRA_CORE_PLUGIN_NAME);
            const coreAllowed = new Set(coreRec ? (Array.isArray(coreRec.allowedIPC) && coreRec.allowedIPC.length ? coreRec.allowedIPC : parsePluginHeader(coreRec.script || '').allowedIPC) : []);
            const candidates = [];
            for (const p of plugins) {
                if (!p?.name || builtin.has(p.name)) continue;
                const h = p.script ? parsePluginHeader(p.script) : { allowedIPC: Array.isArray(p.allowedIPC) ? p.allowedIPC : [] };
                const targetsCore = (h.allowedIPC || []).includes(LIBRA_CORE_PLUGIN_NAME) || (Array.isArray(p.allowedIPC) && p.allowedIPC.includes(LIBRA_CORE_PLUGIN_NAME));
                if (!targetsCore && !allowedSet.has(p.name) && !linkedSet.has(p.name)) continue;
                candidates.push({
                    pluginName: p.name,
                    displayName: String(p.displayName || h.displayName || p.name),
                    version: String(p.versionOfPlugin || h.version || ''),
                    allowed: allowedSet.has(p.name) || coreAllowed.has(p.name),
                    connected: linkedSet.has(p.name)
                });
            }
            return { candidates, allowed: [...allowedSet] };
        };

        const getCustomRegistries = () => (CORE_CONFIG.extensions.customRegistries || []).slice();

        const fetchCustomRegistries = async () => {
            const urls = getCustomRegistries();
            const items = [];
            const errors = [];
            for (const regUrl of urls) {
                try {
                    const baseUrl = regUrl.replace(/[^/]*(\?.*)?$/, '');
                    const sep = regUrl.includes('?') ? '&' : '?';
                    const text = await fetchText(`${regUrl}${sep}t=${Date.now()}`, 12000);
                    const reg = normalizeRegistry(JSON.parse(text), baseUrl, regUrl);
                    if (!reg) throw new LIBRAError('registry.json 형식이 올바르지 않습니다.', 'BAD_REGISTRY');
                    items.push(...reg.extensions);
                } catch (err) {
                    errors.push({ url: regUrl, error: String(err?.message || err) });
                }
            }
            return { urls, items, errors };
        };

        const addCustomRegistry = async (rawUrl, options = {}) => {
            const url = String(rawUrl || '').trim();
            if (!/^https?:\/\/\S+$/i.test(url)) throw new LIBRAError('https:// 또는 http:// 로 시작하는 registry.json URL을 입력하세요.', 'BAD_URL');
            if (url === LIBRA_REGISTRY_URL) throw new LIBRAError('공식 레지스트리는 이미 기본으로 포함되어 있습니다.', 'DUPLICATE_URL');
            let count = 0;
            if (options?.skipVerify !== true) {
                const baseUrl = url.replace(/[^/]*(\?.*)?$/, '');
                const sep = url.includes('?') ? '&' : '?';
                const text = await fetchText(`${url}${sep}t=${Date.now()}`, 12000);
                const reg = normalizeRegistry(JSON.parse(text), baseUrl, url);
                if (!reg) throw new LIBRAError('유효한 LIBRA registry.json 형식이 아닙니다 (extensions 배열 필요).', 'BAD_REGISTRY');
                count = reg.extensions.length;
            }
            const next = normalizeCustomRegistries([...getCustomRegistries(), url]);
            await ConfigStore.update({ extensions: { customRegistries: next } });
            return { ok: true, url, count, registries: next };
        };

        const removeCustomRegistry = async (rawUrl) => {
            const url = String(rawUrl || '').trim();
            const next = getCustomRegistries().filter(u => u !== url);
            await ConfigStore.update({ extensions: { customRegistries: next } });
            return { ok: true, registries: next };
        };

        const listCatalog = async (options = {}) => {
            const { registry, source, error } = await getRegistry(options);
            const custom = await fetchCustomRegistries();
            const mergedRaw = [];
            const seenNames = new Set();
            for (const entry of [...registry.extensions, ...custom.items]) {
                if (!entry?.pluginName || seenNames.has(entry.pluginName)) continue;
                seenNames.add(entry.pluginName);
                mergedRaw.push(entry);
            }
            const state = await installedState();
            const customIpcSet = new Set(CORE_CONFIG.extensions.customIpcAllow || []);
            const items = mergedRaw.map((entry) => {
                const st = state.byName.get(entry.pluginName) || {};
                const installedVersion = String(st.version || '');
                return {
                    ...entry,
                    installed: Boolean(st.installed),
                    connected: Boolean(st.connected),
                    pluginEnabled: st.enabled !== false,
                    installedVersion,
                    updateAvailable: Boolean(st.installed && installedVersion && compareVersions(entry.version, installedVersion) > 0),
                    ipcReady: LIBRA_IPC_ALLOWED_PLUGINS.includes(entry.pluginName) || customIpcSet.has(entry.pluginName),
                    installable: entry.status !== 'migrating' && entry.status !== 'deprecated'
                };
            });
            const coreUpdate = registry.core?.version && compareVersions(registry.core.version, LIBRA_CORE_VERSION) > 0 ? String(registry.core.version) : '';
            return { items, source, error: error || '', dbReadable: state.known, coreUpdate, customRegistries: custom.urls, customErrors: custom.errors };
        };

        const buildPluginRecord = (script, entry, existing = null) => {
            const h = parsePluginHeader(script);
            if (!h.name) throw new LIBRAError('플러그인 헤더에 //@name 이 없습니다.', 'BAD_PLUGIN');
            if (entry?.pluginName && h.name !== entry.pluginName) {
                throw new LIBRAError(`플러그인 이름 불일치 (registry: ${entry.pluginName}, file: ${h.name})`, 'PLUGIN_NAME_MISMATCH');
            }
            if (h.api && h.api !== '3.0') throw new LIBRAError(`지원하지 않는 API 버전: ${h.api}`, 'BAD_API');
            const keepArgs = existing && typeof existing.realArg === 'object' ? existing.realArg : {};
            const realArg = { ...h.realArg };
            for (const k of Object.keys(realArg)) if (Object.prototype.hasOwnProperty.call(keepArgs, k)) realArg[k] = keepArgs[k];
            return {
                name: h.name,
                displayName: h.displayName || entry?.name || h.name,
                script,
                arguments: h.args,
                realArg,
                argMeta: h.argMeta,
                version: '3.0',
                customLink: h.customLink,
                versionOfPlugin: h.version || entry?.version || '',
                updateURL: h.updateURL || entry?.downloadUrl || (entry?.path ? `${LIBRA_RAW_BASE}${entry.path}` : ''),
                enabled: existing ? existing.enabled !== false : true,
                allowedIPC: h.allowedIPC
            };
        };

        const downloadEntry = async (entry) => {
            const url = entry.downloadUrl || `${LIBRA_RAW_BASE}${entry.path}`;
            const sep = url.includes('?') ? '&' : '?';
            const script = await fetchText(`${url}${sep}t=${Date.now()}`, 30000);
            if (!/\/\/@name\s+/.test(script.slice(0, 4096))) throw new LIBRAError(`${entry.name}: 플러그인 파일이 아닙니다.`, 'BAD_PLUGIN');
            return { url, script };
        };

        // Installs or updates several registry entries (official + custom) in one database write.
        const install = async (pluginNames = [], options = {}) => {
            const names = [...new Set((Array.isArray(pluginNames) ? pluginNames : [pluginNames]).map(String).filter(Boolean))];
            const { registry } = await getRegistry({});
            const custom = await fetchCustomRegistries();
            const pool = [...registry.extensions, ...custom.items];
            const entries = names.map(n => pool.find(e => e.pluginName === n || e.id === n)).filter(Boolean);
            const results = [];
            if (!entries.length) return { ok: false, results, reason: 'no_entries' };
            const api = getLibraApiBridge();
            const existing = (await readInstalledPlugins()) || [];
            const downloads = [];
            for (const entry of entries) {
                if (entry.status === 'migrating' && options?.allowMigrating !== true) {
                    results.push({ pluginName: entry.pluginName, ok: false, reason: 'migrating' });
                    continue;
                }
                try {
                    ActivityLog.setStage(`${entry.name} 다운로드 중`);
                    const { url, script } = await downloadEntry(entry);
                    const prev = existing.find(p => p.name === entry.pluginName) || null;
                    downloads.push({ entry, url, record: buildPluginRecord(script, entry, prev), wasInstalled: Boolean(prev) });
                } catch (err) {
                    results.push({ pluginName: entry.pluginName, ok: false, reason: String(err?.message || err) });
                }
            }
            if (!downloads.length) return { ok: false, results };

            // Auto-allow IPC for third-party plugins installed from custom registries
            const builtin = new Set(LIBRA_IPC_ALLOWED_PLUGINS);
            const newThirdPartyNames = downloads.map(d => d.entry.pluginName).filter(n => !builtin.has(n));
            if (newThirdPartyNames.length && options?.autoAllowIpc !== false) {
                const nextCustom = normalizeCustomIpcAllow([...(CORE_CONFIG.extensions.customIpcAllow || []), ...newThirdPartyNames]);
                await ConfigStore.update({ extensions: { customIpcAllow: nextCustom } });
            }

            let granted = true;
            try {
                if (typeof api?.requestPluginPermission === 'function') granted = await api.requestPluginPermission('dbWrite');
            } catch (_) {
                granted = false;
            }
            if (!granted || typeof api?.setDatabase !== 'function') {
                downloads.forEach(d => results.push({ pluginName: d.entry.pluginName, ok: false, reason: 'db_write_denied', manual: { url: d.url, fileName: `${d.entry.pluginName}.js` } }));
                return { ok: false, results, manual: true, downloads: downloads.map(d => ({ url: d.url, script: d.record.script, fileName: `${d.entry.pluginName}.js`, name: d.entry.name })) };
            }

            const merged = existing.map(p => ({ ...p }));
            const customAllowNow = normalizeCustomIpcAllow(CORE_CONFIG.extensions.customIpcAllow || []);
            if (customAllowNow.length) {
                const coreIdx = merged.findIndex(p => p.name === LIBRA_CORE_PLUGIN_NAME);
                if (coreIdx >= 0) {
                    const nextCoreScript = patchCoreScriptIpc(merged[coreIdx].script || '', customAllowNow);
                    merged[coreIdx] = {
                        ...merged[coreIdx],
                        script: nextCoreScript,
                        allowedIPC: parsePluginHeader(nextCoreScript).allowedIPC
                    };
                }
            }
            for (const d of downloads) {
                const idx = merged.findIndex(p => p.name === d.record.name);
                if (idx >= 0) merged[idx] = { ...merged[idx], ...d.record };
                else merged.push(d.record);
            }
            try {
                await api.setDatabase({ plugins: merged });
            } catch (err) {
                downloads.forEach(d => results.push({ pluginName: d.entry.pluginName, ok: false, reason: `db_write_failed: ${err?.message || err}`, manual: { url: d.url, fileName: `${d.entry.pluginName}.js` } }));
                return { ok: false, results, manual: true, downloads: downloads.map(d => ({ url: d.url, script: d.record.script, fileName: `${d.entry.pluginName}.js`, name: d.entry.name })) };
            }
            // Verify what the host actually accepted (the user may decline individual plugins).
            const after = await readInstalledPlugins();
            for (const d of downloads) {
                const landed = after ? after.some(p => p.name === d.record.name && String(p.script || '').length === d.record.script.length) : true;
                results.push({ pluginName: d.entry.pluginName, ok: landed, version: d.record.versionOfPlugin, updated: d.wasInstalled, reason: landed ? '' : 'declined' });
                if (landed) ActivityLog.complete(`${d.entry.name} v${d.record.versionOfPlugin} ${d.wasInstalled ? '업데이트' : '설치'} 완료`);
            }
            const okCount = results.filter(r => r.ok).length;
            if (okCount > 0 && options?.reload !== false) {
                trackTimeout(() => {
                    try { void getLibraApiBridge()?.loadPlugins?.(); } catch (_) {}
                }, Number(options?.reloadDelayMs ?? 600));
            }
            return { ok: okCount > 0, results, reloading: okCount > 0 && options?.reload !== false };
        };

        // Manual fallback: hand the file to the user (RisuAI → 플러그인 → 가져오기).
        const downloadToDevice = async (pluginName) => {
            const { registry } = await getRegistry({});
            const custom = await fetchCustomRegistries();
            const entry = [...registry.extensions, ...custom.items].find(e => e.pluginName === pluginName || e.id === pluginName);
            if (!entry) return { ok: false, reason: 'not_in_registry' };
            const { url, script } = await downloadEntry(entry);
            const doc = getRootDoc();
            try {
                const Blob_ = doc?.defaultView?.Blob || globalThis.Blob;
                const URL_ = doc?.defaultView?.URL || globalThis.URL;
                if (Blob_ && URL_?.createObjectURL && doc?.createElement) {
                    const blob = new Blob_([script], { type: 'text/javascript' });
                    const href = URL_.createObjectURL(blob);
                    const a = doc.createElement('a');
                    a.href = href;
                    a.download = `${entry.pluginName}.js`;
                    doc.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => { try { URL_.revokeObjectURL(href); } catch (_) {} }, 4000);
                    return { ok: true, url, fileName: a.download };
                }
            } catch (_) {}
            return { ok: false, url, reason: 'blob_unavailable' };
        };

        const uninstall = async (pluginName) => {
            const api = getLibraApiBridge();
            const existing = await readInstalledPlugins();
            if (!existing) return { ok: false, reason: 'db_unreadable' };
            const name = String(pluginName || '');
            if (!existing.some(p => p.name === name)) return { ok: false, reason: 'not_installed' };
            if (name === LIBRA_CORE_PLUGIN_NAME) return { ok: false, reason: 'core_protected' };
            try {
                if (typeof api?.requestPluginPermission === 'function' && !(await api.requestPluginPermission('dbWrite'))) return { ok: false, reason: 'db_write_denied' };
                await api.setDatabase({ plugins: existing.filter(p => p.name !== name) });
            } catch (err) {
                return { ok: false, reason: String(err?.message || err) };
            }
            const rec = ExtensionKernel.findByPluginName(name);
            if (rec) await ExtensionKernel.unregister(rec.manifest.id, 'uninstalled');
            trackTimeout(() => { try { void getLibraApiBridge()?.loadPlugins?.(); } catch (_) {} }, 600);
            return { ok: true };
        };

        const checkUpdates = async () => {
            const cat = await listCatalog({ refresh: true });
            return {
                source: cat.source,
                core: cat.coreUpdate ? { current: LIBRA_CORE_VERSION, latest: cat.coreUpdate } : null,
                extensions: cat.items.filter(i => i.updateAvailable).map(i => ({ pluginName: i.pluginName, name: i.name, current: i.installedVersion, latest: i.version }))
            };
        };

        return Object.freeze({
            getRegistry,
            listCatalog,
            install,
            uninstall,
            downloadToDevice,
            checkUpdates,
            parsePluginHeader,
            buildPluginRecord,
            compareVersions,
            patchCoreScriptIpc,
            syncCoreIpcHeader,
            allowExternalIpc,
            revokeExternalIpc,
            listExternalCandidates,
            getCustomRegistries,
            addCustomRegistry,
            removeCustomRegistry,
            repoUrl: LIBRA_REPO_URL,
            rawBase: LIBRA_RAW_BASE
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [CORE] Request pipeline — long-term memory recall + extension contributions
    //   2-tier prompt-cache split (unchanged from v3):
    //     • archive block → right after the last system/developer message (KV-cache friendly)
    //     • live block    → right before the last user message (trailing assistant prefill stays last)
    // ══════════════════════════════════════════════════════════════
    const estimatePromptTokens = (text) => {
        try {
            const n = TokenizerEngine?.estimateTokens?.(String(text || ''));
            if (Number.isFinite(n) && n > 0) return n;
        } catch (_) {}
        return Math.ceil(String(text || '').length / 3);
    };

    // Rank extension contributions and fit them into the extension token budget.
    const selectExtensionContributions = (items = [], budgetTokens = 4500) => {
        const PRIORITY_RANK = { required: 0, conditional: 1, optional: 2 };
        const ranked = items.slice().sort((a, b) => {
            if (a.mustInclude !== b.mustInclude) return a.mustInclude ? -1 : 1;
            const pa = PRIORITY_RANK[a.priority] ?? 1;
            const pb = PRIORITY_RANK[b.priority] ?? 1;
            if (pa !== pb) return pa - pb;
            return (b.relevance + b.weightBoost) - (a.relevance + a.weightBoost);
        });
        const selected = [];
        const skipped = [];
        const seenText = new Set();
        let used = 0;
        for (const item of ranked) {
            const norm = item.text.replace(/\s+/g, ' ').trim();
            if (seenText.has(norm)) { skipped.push({ key: item.key, reason: 'duplicate' }); continue; }
            const cost = estimatePromptTokens(item.text);
            if (!item.mustInclude && used + cost > budgetTokens) { skipped.push({ key: item.key, reason: 'budget', cost }); continue; }
            seenText.add(norm);
            selected.push(item);
            used += cost;
        }
        return { selected, skipped, usedTokens: used };
    };

    const injectTwoTierBlocks = (messages, staticBlock, liveBlock) => {
        const result = messages.slice();
        const controlRoles = new Set(['system', 'developer']);
        const roleOf = (m) => String(m?.role || '').trim().toLowerCase();
        const injectionRole = result.some(m => roleOf(m) === 'developer') ? 'developer' : 'system';
        if (staticBlock) {
            let lastControlIdx = -1;
            for (let i = result.length - 1; i >= 0; i -= 1) {
                if (controlRoles.has(roleOf(result[i]))) { lastControlIdx = i; break; }
            }
            const msg = { role: injectionRole, content: staticBlock };
            if (lastControlIdx >= 0) result.splice(lastControlIdx + 1, 0, msg);
            else result.unshift(msg);
        }
        if (liveBlock) {
            let lastUserIdx = -1;
            for (let i = result.length - 1; i >= 0; i -= 1) {
                if (roleOf(result[i]) === 'user') { lastUserIdx = i; break; }
            }
            const msg = { role: injectionRole, content: liveBlock };
            if (lastUserIdx >= 0) {
                result.splice(lastUserIdx, 0, msg);
            } else {
                const lastIdx = result.length - 1;
                if (lastIdx >= 0 && roleOf(result[lastIdx]) === 'assistant') result.splice(lastIdx, 0, msg);
                else result.push(msg);
            }
        }
        return result;
    };

    const classifyRequest = (type, safeMessages) => {
        if (libraMainUnloaded) return 'unloaded';
        if (!CORE_CONFIG.masterEnabled) return 'master-off';
        if (!Utils.isNarrativeRequestType(type)) return 'non-narrative';
        if (Utils.isAuxiliaryPromptRequest(safeMessages)) return 'auxiliary';
        try { if (Utils.isGigaTransTranslationRequest(safeMessages)) return 'gigatrans'; } catch (_) {}
        try { if (Utils.isLightBoardModuleRequestMessages(safeMessages)) return 'lightboard'; } catch (_) {}
        if (ExtensionKernel.isExtensionCallRequest(safeMessages)) return 'extension-call';
        if (isInFlightRisuAuxRequest(safeMessages)) return 'risuai-aux-self';
        return '';
    };

    const RequestPipeline = (() => {
        const run = async (messages, type) => {
            const container = extractRequestMessageContainer(messages);
            const safeMessages = normalizeRequestMessages(container.messages);
            const skipReason = classifyRequest(type, safeMessages);
            if (skipReason) {
                if (CORE_CONFIG.debug) console.log(`[LIBRA] beforeRequest skipped: ${skipReason} (${type})`);
                return messages;
            }
            const startedAt = Date.now();
            const scope = await LibraDbMemoryEngine.resolveCurrentChatScope(true);
            if (!scope?.chat) return messages;
            MemoryState._activeScopeKey = scope.rawScopeId || scope.chatKey;
            MemoryState._activeChatId = scope.chat?.id || null;

            const lastUserForOoc = safeMessages.filter(m => m.role === 'user').slice(-1)[0];
            const rawUserForOoc = Utils.getMessageText ? Utils.getMessageText(lastUserForOoc) : String(lastUserForOoc?.content || '');
            const ooc = CORE_CONFIG.memory.oocAutoSilence !== false
                ? LibraDbMemoryEngine.parseOocRequest(safeMessages, { userText: rawUserForOoc, oocMode: CORE_CONFIG.memory.oocMode })
                : { active: false, queryTriggered: false, queryText: '', rawUserText: rawUserForOoc, source: '', targets: { memory: false, all: false, extensions: [] } };

            if (ooc.active && !ooc.queryTriggered) {
                MemoryState.lastRequestOoc = { at: Date.now(), chatKey: scope.chatKey, active: true, mode: 'silent', source: ooc.source };
                MemoryState.lastInjection = {
                    at: Date.now(),
                    durationMs: Date.now() - startedAt,
                    chatKey: scope.chatKey,
                    memoryChars: 0,
                    memoryStats: null,
                    extensions: [],
                    skipped: [],
                    extensionTokens: 0,
                    staticChars: 0,
                    liveChars: 0,
                    ooc: true,
                    oocMode: 'silent',
                    skipReason: 'ooc_mode_silent'
                };
                if (CORE_CONFIG.debug) console.log(`[LIBRA] OOC auto-silence (${ooc.source || 'auto'})`);
                return messages;
            }

            if (ooc.queryTriggered) {
                MemoryState.lastRequestOoc = { at: Date.now(), chatKey: scope.chatKey, active: true, mode: 'query', queryText: ooc.queryText };
                if (!ooc.queryText) {
                    MemoryState.lastInjection = {
                        at: Date.now(),
                        durationMs: Date.now() - startedAt,
                        chatKey: scope.chatKey,
                        memoryChars: 0,
                        memoryStats: null,
                        extensions: [],
                        skipped: [],
                        extensionTokens: 0,
                        staticChars: 0,
                        liveChars: 0,
                        ooc: true,
                        oocMode: 'query',
                        readOnly: true,
                        skipReason: 'ooc_empty_query'
                    };
                    return messages;
                }
                const store = await LibraDbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
                let recall = null;
                let cutInfo = null;
                if (CORE_CONFIG.memory.enabled && ooc.targets.memory) {
                    cutInfo = await LibraDbMemoryEngine.evaluateContextCut(store, scope.chat, safeMessages, CORE_CONFIG.memory, { readOnly: true });
                    recall = await LibraDbMemoryEngine.buildRecallContext(store, safeMessages, {
                        cfg: CORE_CONFIG,
                        queryText: ooc.queryText,
                        focusText: ooc.queryText,
                        excludeRecentTurns: 0,
                        totalBudgetChars: CORE_CONFIG.memory.recallBudgetChars,
                        cutInfo
                    });
                }
                const turnContext = {
                    type: String(type || ''),
                    scopeId: scope.rawScopeId,
                    chatId: scope.chat?.id || '',
                    scope: { scopeId: scope.rawScopeId, chatKey: scope.chatKey, label: scope.label, characterName: scope.char?.name || '' },
                    userText: ooc.queryText.slice(0, 6000),
                    turn: Math.max(MemoryEngine.getCurrentTurn(), LibraDbMemoryEngine.getActiveRecords(store).filter(r => r.origin === 'live').length),
                    memory: recall ? {
                        staticBlock: String(recall.staticBlock || ''),
                        dynamicBlock: String(recall.dynamicBlock || ''),
                        stats: recall.stats || {}
                    } : null,
                    continuityState: recall?.continuityState || null,
                    ooc: { active: true, mode: 'query', queryText: ooc.queryText, targets: ooc.targets, readOnly: true }
                };
                const rawContributions = (ooc.targets.all || ooc.targets.extensions.length)
                    ? await ExtensionKernel.collectPromptContributions(turnContext).catch(() => [])
                    : [];
                const filteredContributions = rawContributions.filter(item => ooc.targets.all || ooc.targets.extensions.includes(item.extensionId));
                const picked = selectExtensionContributions(filteredContributions, CORE_CONFIG.extensions.promptBudgetTokens);
                const memStatic = String(recall?.split ? recall.staticBlock : '').trim();
                const memDynamic = String(recall?.split ? recall.dynamicBlock : (recall?.block || '')).trim();
                const evidenceParts = [];
                if (memStatic) evidenceParts.push(memStatic);
                if (memDynamic) evidenceParts.push(memDynamic);
                for (const item of picked.selected) evidenceParts.push(item.text);
                const oocBlockLines = [
                    '[LIBRA OOC Memory Query | role="readonly"]',
                    'OOC Answer Mode: Respond strictly Out-Of-Character (OOC) to answer the user\'s memory question using ONLY the verified memory evidence below. Do not advance the RP scene or act in-character. Wrap your reply in <ooc>...</ooc> if appropriate, and clearly state if a detail is not found in memory.',
                    `Question: ${ooc.queryText}`,
                    evidenceParts.length ? evidenceParts.join('\n\n') : '(No matching verified memory records were found for this query.)'
                ];
                const oocBlock = oocBlockLines.join('\n\n');
                MemoryState.lastInjection = {
                    at: Date.now(),
                    durationMs: Date.now() - startedAt,
                    chatKey: scope.chatKey,
                    memoryChars: memStatic.length + memDynamic.length,
                    memoryStats: recall?.stats || null,
                    extensions: picked.selected.map(i => ({ ext: i.extensionId, key: i.key, tier: i.tier, chars: i.text.length })),
                    skipped: picked.skipped,
                    extensionTokens: picked.usedTokens,
                    staticChars: 0,
                    liveChars: oocBlock.length,
                    ooc: true,
                    oocMode: 'query',
                    oocQuery: ooc.queryText,
                    readOnly: true
                };
                const next = injectTwoTierBlocks(safeMessages, '', oocBlock);
                ActivityLog.push('inject', `OOC @기억 조회 (읽기 전용) · ${ooc.queryText.slice(0, 32)}`);
                return rebuildRequestPayload(container, next);
            }

            const sanitizedReq = LibraDbMemoryEngine.sanitizeOutgoingMessages(safeMessages, {
                stripArtifacts: CORE_CONFIG.memory.cleanContextPackets !== false,
                stripLegacyHayaku: CORE_CONFIG.memory.cleanLegacyHayakuPackets === true
            });
            const reqCleanMessages = sanitizedReq.messages;
            MemoryState.lastRequestOoc = null;
            let store = null;
            let recall = null;
            let cutInfo = null;
            if (CORE_CONFIG.memory.enabled) {
                const lore = MemoryEngine.getLorebook(scope.char, scope.chat) || [];
                const effectiveChat = LibraDbMemoryEngine.trimChatForInFlightReroll(scope.chat, reqCleanMessages);
                store = await LibraDbMemoryEngine.loadChatStore(scope.chatKey, scope.rawScopeId);
                const syncRes = await LibraDbMemoryEngine.syncLiveChat(store, effectiveChat, scope.label, { lore, scope, char: scope.char });
                await MemorySync.notifyBranchIfNew(store, scope).catch(() => false);
                await MemorySync.notifyTurnRevertedIfNeeded(store, scope, syncRes).catch(() => false);
                const activeLiveCount = LibraDbMemoryEngine.getActiveRecords(store).filter(r => r.origin === 'live').length;
                MemoryEngine.setTurn(syncRes?.reverted ? activeLiveCount : Math.max(
                    MemoryEngine.getCurrentTurn(),
                    activeLiveCount
                ));
                cutInfo = await LibraDbMemoryEngine.evaluateContextCut(store, effectiveChat, reqCleanMessages, CORE_CONFIG.memory, { readOnly: false });
                const visForQuery = cutInfo?.omittedCount > 0 ? LibraDbMemoryEngine.filterCutMessages(reqCleanMessages, cutInfo) : reqCleanMessages;
                const lastUser = visForQuery.filter(m => m.role === 'user').slice(-1)[0];
                const userText = Utils.getMessageText ? Utils.getMessageText(lastUser) : String(lastUser?.content || '');
                recall = await LibraDbMemoryEngine.buildRecallContext(store, reqCleanMessages, {
                    cfg: CORE_CONFIG,
                    queryText: userText,
                    focusText: userText,
                    excludeRecentTurns: CORE_CONFIG.memory.excludeRecentTurns,
                    totalBudgetChars: CORE_CONFIG.memory.recallBudgetChars,
                    cutInfo
                });
                if (store.manifestDirty) await LibraDbMemoryEngine.saveChatStore(store, scope.label).catch(() => undefined);
            }

            const outgoingBase = cutInfo?.omittedCount > 0 ? LibraDbMemoryEngine.filterCutMessages(reqCleanMessages, cutInfo) : reqCleanMessages;
            const lastUserMsg = outgoingBase.filter(m => m.role === 'user').slice(-1)[0];
            const turnContext = {
                type: String(type || ''),
                scopeId: scope.rawScopeId,
                chatId: scope.chat?.id || '',
                scope: { scopeId: scope.rawScopeId, chatKey: scope.chatKey, label: scope.label, characterName: scope.char?.name || '' },
                userText: String(Utils.getMessageText ? Utils.getMessageText(lastUserMsg) : (lastUserMsg?.content || '')).slice(0, 6000),
                turn: MemoryEngine.getCurrentTurn(),
                memory: recall ? {
                    staticBlock: String(recall.staticBlock || ''),
                    dynamicBlock: String(recall.dynamicBlock || ''),
                    stats: recall.stats || {}
                } : null,
                continuityState: recall?.continuityState || null
            };
            const contributions = await ExtensionKernel.collectPromptContributions(turnContext).catch(() => []);
            const picked = selectExtensionContributions(contributions, CORE_CONFIG.extensions.promptBudgetTokens);

            const archiveParts = [];
            const liveParts = [];
            const memStatic = String(recall?.split ? recall.staticBlock : '').trim();
            const memDynamic = String(recall?.split ? recall.dynamicBlock : (recall?.block || '')).trim();
            if (memStatic) archiveParts.push(memStatic);
            for (const item of picked.selected.filter(i => i.tier === 'archive')) archiveParts.push(item.text);
            if (memDynamic) liveParts.push(memDynamic);
            for (const item of picked.selected.filter(i => i.tier !== 'archive')) liveParts.push(item.text);
            if (CORE_CONFIG.memory.enabled && CORE_CONFIG.memory.packetMode === 'inline') {
                liveParts.push(LibraDbMemoryEngine.buildInlinePacketGuide(CORE_CONFIG.memory, recall?.openHooks || []));
            }

            const staticBlock = archiveParts.length ? `[LIBRA Static Context | role="archive"]\n${archiveParts.join('\n\n')}` : '';
            const liveBlock = liveParts.length ? `[LIBRA Live Context | role="live"]\n${liveParts.join('\n\n')}` : '';

            MemoryState.lastInjection = {
                at: Date.now(),
                durationMs: Date.now() - startedAt,
                chatKey: scope.chatKey,
                memoryChars: memStatic.length + memDynamic.length,
                memoryStats: recall?.stats || null,
                extensions: picked.selected.map(i => ({ ext: i.extensionId, key: i.key, tier: i.tier, chars: i.text.length })),
                skipped: picked.skipped,
                extensionTokens: picked.usedTokens,
                staticChars: staticBlock.length,
                liveChars: liveBlock.length,
                packetMode: CORE_CONFIG.memory.packetMode || 'llm',
                strippedArtifacts: Number(sanitizedReq?.strippedCount || 0),
                cutIndex: Number(cutInfo?.cutIndex ?? -1),
                omittedCount: Number(cutInfo?.omittedCount || 0),
                cacheFrozen: Boolean(cutInfo?.cacheFrozen)
            };
            if (!staticBlock && !liveBlock) {
                if (cutInfo?.omittedCount > 0 || sanitizedReq?.strippedCount > 0) {
                    ActivityLog.push('inject', `컨텍스트 정리${cutInfo?.omittedCount ? ` · 컷 ${cutInfo.omittedCount}턴` : ''}${sanitizedReq?.strippedCount ? ` · 표식 ${sanitizedReq.strippedCount}건 제거` : ''}`);
                    return rebuildRequestPayload(container, outgoingBase);
                }
                return messages;
            }
            const injected = injectTwoTierBlocks(outgoingBase, staticBlock, liveBlock);
            const next = LibraDbMemoryEngine.reconcileFooterContractMessages(injected, CORE_CONFIG.memory);
            ActivityLog.push('inject', `컨텍스트 주입 · 기억 ${memStatic.length + memDynamic.length}자 · 확장 ${picked.selected.length}건${cutInfo?.omittedCount ? ` · 컷 ${cutInfo.omittedCount}턴` : ''}`);
            return rebuildRequestPayload(container, next);
        };

        const beforeRequest = async (messages, type) => {
            try {
                return await run(messages, type);
            } catch (err) {
                console.warn('[LIBRA] beforeRequest failed (request passes through unchanged):', err?.message || err);
                ActivityLog.fail(`요청 처리 실패: ${err?.message || err}`);
                return messages;
            }
        };

        const afterRequest = async (content, type) => {
            try {
                if (CORE_CONFIG.memory.oocAutoSilence !== false) {
                    const recentOoc = MemoryState.lastRequestOoc?.active === true
                        && (Date.now() - Number(MemoryState.lastRequestOoc.at || 0)) <= 120000;
                    if (recentOoc || LibraDbMemoryEngine.isOocResponseContent(content)) {
                        return content;
                    }
                }
                // No in-flight-extension gate here: an extension's own AI call is not a narrative request type,
                // and the scheduled sync is debounced and idempotent, so a concurrent user turn must not be missed.
                if (!libraMainUnloaded && CORE_CONFIG.masterEnabled && CORE_CONFIG.memory.enabled && Utils.isNarrativeRequestType(type)) {
                    MemorySync.schedule({ reason: 'afterRequest' }, 600);
                }
            } catch (_) {}
            return content;
        };

        return Object.freeze({ beforeRequest, afterRequest, injectTwoTierBlocks, selectExtensionContributions });
    })();

    // ══════════════════════════════════════════════════════════════
    // [PERMISSIONS] Upfront RisuAI v3 permission registration & audit
    // ══════════════════════════════════════════════════════════════
    const LIBRA_PERMS_STORAGE_KEY = 'libra:core:startup-perms:v1';
    const LIBRA_PERM_DENY_TTL_MS = Math.floor(2.9 * 24 * 60 * 60 * 1000);
    const LIBRA_CORE_REQUIRED_PERMISSIONS = Object.freeze([
        Object.freeze({ id: 'db', label: 'DB 읽기', reason: '채팅·캐릭터·모듈 정규식·플러그인 목록 조회' }),
        Object.freeze({ id: 'dbWrite', label: 'DB 쓰기', reason: '확장 플러그인 설치·제거 및 외부 IPC 허용 동기화' }),
        Object.freeze({ id: 'mainDom', label: '호스트 화면(DOM)', reason: '통합 책장 플로팅바 표시 및 이동' }),
        Object.freeze({ id: 'replacer', label: '요청/응답 훅', reason: '장기기억 주입·컨텍스트 커터·인라인 패킷 처리' })
    ]);

    const LibraPermissions = (() => {
        const permSig = LIBRA_CORE_REQUIRED_PERMISSIONS.map(p => p.id).join(',');
        const results = Object.create(null);
        let requestedAt = 0;
        let localStorageReady = false;
        let inFlight = null;

        const requestOne = async (permId) => {
            const id = String(permId || '').trim();
            if (!id) return false;
            const api = getLibraApiBridge();
            let granted = false;
            try {
                if (typeof api?.requestPluginPermission === 'function') {
                    granted = Boolean(await Promise.resolve(api.requestPluginPermission(id)));
                }
            } catch (_) {
                granted = false;
            }
            results[id] = granted;
            return granted;
        };

        const getState = () => ({
            required: LIBRA_CORE_REQUIRED_PERMISSIONS.map(p => ({ ...p, granted: Object.prototype.hasOwnProperty.call(results, p.id) ? results[p.id] : null })),
            results: Object.fromEntries(LIBRA_CORE_REQUIRED_PERMISSIONS.map(p => [p.id, Object.prototype.hasOwnProperty.call(results, p.id) ? results[p.id] : null])),
            allGranted: LIBRA_CORE_REQUIRED_PERMISSIONS.every(p => results[p.id] === true),
            denied: LIBRA_CORE_REQUIRED_PERMISSIONS.filter(p => results[p.id] === false).map(p => p.id),
            localStorageReady,
            requestedAt
        });

        const requestAll = async (options = {}) => {
            const force = Boolean(options?.force);
            if (inFlight && !force) return inFlight;
            if (inFlight && force) {
                await inFlight.catch(() => undefined);
            }
            const run = (async () => {
                const api = getLibraApiBridge();
                const saved = !force ? await readStorageJson(LIBRA_PERMS_STORAGE_KEY).catch(() => null) : null;
                const canSkipDenied = Boolean(
                    !force
                    && saved
                    && saved.version === LIBRA_CORE_VERSION
                    && saved.sig === permSig
                    && Number.isFinite(Number(saved.ts))
                    && (Date.now() - Number(saved.ts)) < LIBRA_PERM_DENY_TTL_MS
                );

                for (const item of LIBRA_CORE_REQUIRED_PERMISSIONS) {
                    if (libraMainUnloaded) break;
                    if (canSkipDenied && saved.results?.[item.id] === false) {
                        results[item.id] = false;
                        continue;
                    }
                    if (typeof api?.requestPluginPermission === 'function') {
                        await requestOne(item.id);
                    } else if (item.id === 'db') {
                        results.db = await Promise.resolve(api?.getDatabase?.(['enabledModules'])).then(Boolean).catch(() => false);
                    } else if (item.id === 'mainDom') {
                        results.mainDom = await Promise.resolve(api?.getRootDocument?.()).then(Boolean).catch(() => false);
                    } else {
                        results[item.id] = null;
                    }
                }

                if (!libraMainUnloaded && typeof api?.getLocalPluginStorage === 'function') {
                    await Promise.resolve(api.getLocalPluginStorage())
                        .then((st) => { localStorageReady = Boolean(st); })
                        .catch(() => { localStorageReady = false; });
                }

                requestedAt = Date.now();
                await writeStorageJson(LIBRA_PERMS_STORAGE_KEY, {
                    version: LIBRA_CORE_VERSION,
                    sig: permSig,
                    ts: requestedAt,
                    results: getState().results,
                    localStorageReady
                }).catch(() => false);
                return getState();
            })();

            inFlight = run;
            try {
                return await run;
            } finally {
                if (inFlight === run) inFlight = null;
            }
        };

        return Object.freeze({
            list: () => LIBRA_CORE_REQUIRED_PERMISSIONS,
            getState,
            requestOne,
            requestAll
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [GUI] Design tokens & styles (LIBRA v4 GUI — full redesign)
    // ══════════════════════════════════════════════════════════════
    const LIBRA_GUI_CSS = `
#libra-root{--lb-bg:#0a0c11;--lb-panel:#11141b;--lb-panel2:#161a23;--lb-raise:#1b202b;--lb-line:#232836;--lb-line2:#2e3545;--lb-text:#e8eaf0;--lb-muted:#9aa2b3;--lb-dim:#6b7386;--lb-gold:#d9b26a;--lb-gold2:#c3974a;--lb-ink:#1b1408;--lb-blue:#86a3ff;--lb-ok:#49d29b;--lb-warn:#f1c25b;--lb-bad:#f37c7c;--lb-r:14px;
position:fixed;inset:0;z-index:10000;display:flex;justify-content:center;overflow:hidden;color:var(--lb-text);font:14px/1.55 'Pretendard','Noto Sans KR','Apple SD Gothic Neo',system-ui,-apple-system,'Segoe UI',sans-serif;
background:radial-gradient(1100px 560px at 8% -12%,rgba(217,178,106,.11),transparent 60%),radial-gradient(900px 520px at 108% 112%,rgba(134,163,255,.10),transparent 60%),var(--lb-bg);-webkit-font-smoothing:antialiased}
#libra-root *{box-sizing:border-box}
#libra-root ::-webkit-scrollbar{width:10px;height:10px}#libra-root ::-webkit-scrollbar-thumb{background:#262c3a;border-radius:10px;border:2px solid transparent;background-clip:padding-box}
#libra-root button{font:inherit;color:inherit}
#libra-root a{color:var(--lb-blue);text-decoration:none}
.lb-shell{display:grid;grid-template-columns:236px minmax(0,1fr);grid-template-rows:minmax(0,1fr);width:100%;max-width:1320px;height:100%;min-height:0;overflow:hidden}
.lb-side{display:flex;flex-direction:column;gap:4px;padding:22px 14px;border-right:1px solid var(--lb-line);background:rgba(13,16,22,.72)}
.lb-brand{display:flex;align-items:center;gap:11px;padding:2px 8px 20px}
.lb-mark{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-size:19px;color:var(--lb-ink);background:linear-gradient(145deg,#f0d397,#c3974a);box-shadow:0 6px 18px rgba(217,178,106,.25)}
.lb-brand b{display:block;font-size:14.5px;letter-spacing:-.01em}.lb-brand small{display:block;color:var(--lb-dim);font-size:11.5px}
.lb-nav{appearance:none;display:flex;align-items:center;gap:11px;width:100%;padding:10px 12px;border:0;border-radius:10px;background:transparent;color:var(--lb-muted);cursor:pointer;text-align:left;transition:background .15s,color .15s}
.lb-nav:hover{background:rgba(255,255,255,.03);color:var(--lb-text)}
.lb-nav.is-active{background:var(--lb-panel2);color:var(--lb-text);box-shadow:inset 3px 0 0 var(--lb-gold)}
.lb-nav i{font-style:normal;width:20px;text-align:center}.lb-nav span{flex:1}
.lb-dot{width:7px;height:7px;border-radius:50%;background:var(--lb-dim)}.lb-dot.ok{background:var(--lb-ok)}.lb-dot.warn{background:var(--lb-warn)}.lb-dot.bad{background:var(--lb-bad)}
.lb-side-foot{margin-top:auto;display:grid;gap:8px;padding:14px 8px 0;border-top:1px solid var(--lb-line);color:var(--lb-dim);font-size:12px}
.lb-main{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;overflow:hidden}
.lb-top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 30px;border-bottom:1px solid var(--lb-line);flex:none}
.lb-top h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.015em}.lb-top p{margin:2px 0 0;color:var(--lb-muted);font-size:13px}
.lb-top-right{display:flex;align-items:center;gap:8px;flex:none}
.lb-content{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:24px 30px 96px}
.lb-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.lb-grid.two{grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
.lb-card{background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:var(--lb-r);padding:18px}
.lb-card.click{cursor:pointer;transition:border-color .15s,transform .15s}.lb-card.click:hover{border-color:var(--lb-line2);transform:translateY(-1px)}
.lb-card h3{margin:0;font-size:14.5px;font-weight:650}.lb-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.lb-kicker{color:var(--lb-dim);font-size:11.5px;letter-spacing:.06em;text-transform:uppercase}
.lb-stat{font-size:28px;font-weight:700;letter-spacing:-.02em;line-height:1.15}.lb-stat small{font-size:13px;color:var(--lb-muted);font-weight:500;margin-left:4px}
.lb-sub{color:var(--lb-muted);font-size:12.5px}.lb-dim{color:var(--lb-dim)}.lb-mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.lb-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;border:1px solid var(--lb-line2);color:var(--lb-muted);white-space:nowrap}
.lb-pill.ok{color:var(--lb-ok);border-color:rgba(73,210,155,.35);background:rgba(73,210,155,.08)}
.lb-pill.warn{color:var(--lb-warn);border-color:rgba(241,194,91,.35);background:rgba(241,194,91,.08)}
.lb-pill.bad{color:var(--lb-bad);border-color:rgba(243,124,124,.35);background:rgba(243,124,124,.08)}
.lb-pill.gold{color:var(--lb-gold);border-color:rgba(217,178,106,.4);background:rgba(217,178,106,.08)}
.lb-pill.blue{color:var(--lb-blue);border-color:rgba(134,163,255,.35);background:rgba(134,163,255,.08)}
.lb-chip{display:inline-block;padding:2px 8px;margin:2px 4px 2px 0;border-radius:7px;font-size:11.5px;background:var(--lb-panel2);border:1px solid var(--lb-line);color:var(--lb-muted)}
.lb-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border-radius:10px;border:1px solid var(--lb-line2);background:var(--lb-panel2);color:var(--lb-text);font-size:13px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,opacity .15s}
.lb-btn:hover{background:var(--lb-raise);border-color:#3b4356}
.lb-btn.primary{background:linear-gradient(180deg,#e6c27e,#c99c4f);border-color:transparent;color:var(--lb-ink);font-weight:700}.lb-btn.primary:hover{filter:brightness(1.05)}
.lb-btn.ghost{background:transparent}.lb-btn.danger{color:var(--lb-bad)}.lb-btn.sm{padding:5px 10px;font-size:12px;border-radius:8px}
.lb-btn[disabled]{opacity:.45;cursor:not-allowed;filter:none}
.lb-icon-btn{appearance:none;width:34px;height:34px;border-radius:10px;border:1px solid var(--lb-line2);background:var(--lb-panel2);cursor:pointer;display:grid;place-items:center}
.lb-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.lb-sec{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:30px 0 12px}.lb-sec:first-child{margin-top:0}
.lb-sec h2{margin:0;font-size:15px;font-weight:700}.lb-sec p{margin:2px 0 0;color:var(--lb-muted);font-size:12.5px}
.lb-form{display:grid;gap:14px}.lb-row{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}
.lb-field{display:grid;gap:6px;min-width:0}.lb-field>label{font-size:12.5px;color:var(--lb-muted);font-weight:550}
.lb-help{font-size:12px;color:var(--lb-dim)}
.lb-input,.lb-select,.lb-textarea{width:100%;padding:9px 12px;border-radius:10px;border:1px solid var(--lb-line2);background:#0c0f15;color:var(--lb-text);font:inherit;font-size:13.5px;outline:none;transition:border-color .15s,box-shadow .15s}
.lb-textarea{min-height:90px;resize:vertical}
.lb-input:focus,.lb-select:focus,.lb-textarea:focus{border-color:var(--lb-gold);box-shadow:0 0 0 3px rgba(217,178,106,.14)}
.lb-inline{display:flex;gap:8px}.lb-inline>.lb-input{flex:1}
.lb-switch{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:10px 0;cursor:pointer}
.lb-switch+.lb-switch{border-top:1px solid var(--lb-line)}
.lb-switch b{display:block;font-size:13.5px;font-weight:600}.lb-switch small{display:block;color:var(--lb-dim);font-size:12px}
.lb-switch input{position:absolute;opacity:0;pointer-events:none}
.lb-track{flex:none;width:40px;height:23px;border-radius:999px;background:#2a3141;position:relative;transition:background .18s}
.lb-track::after{content:'';position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#cfd4de;transition:transform .18s}
.lb-switch input:checked+.lb-track{background:var(--lb-gold)}.lb-switch input:checked+.lb-track::after{transform:translateX(17px);background:#fff}
.lb-banner{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;margin-bottom:18px;border-radius:var(--lb-r);border:1px solid rgba(217,178,106,.35);background:linear-gradient(90deg,rgba(217,178,106,.12),rgba(217,178,106,.03))}
.lb-banner.info{border-color:rgba(134,163,255,.3);background:linear-gradient(90deg,rgba(134,163,255,.10),rgba(134,163,255,.02))}
.lb-hero{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:20px 22px;margin-bottom:18px;border-radius:18px;border:1px solid var(--lb-line);background:linear-gradient(120deg,rgba(217,178,106,.10),rgba(17,20,27,.6) 45%,rgba(134,163,255,.08))}
.lb-hero h2{margin:0;font-size:18px}.lb-hero p{margin:3px 0 0;color:var(--lb-muted);font-size:13px}
.lb-power{display:flex;align-items:center;gap:12px}
.lb-log{display:grid}.lb-log-item{display:grid;grid-template-columns:56px 18px 1fr;gap:8px;align-items:baseline;padding:7px 0;border-bottom:1px dashed var(--lb-line);font-size:12.5px}
.lb-log-item:last-child{border-bottom:0}.lb-log-item time{color:var(--lb-dim);font-size:11.5px}
.lb-kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:12.5px}.lb-kv dt{color:var(--lb-dim)}.lb-kv dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.lb-ext{display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:14px;align-items:start}
.lb-ext-icon{width:46px;height:46px;border-radius:13px;display:grid;place-items:center;font-size:22px;background:var(--lb-panel2);border:1px solid var(--lb-line2)}
.lb-ext h3{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.lb-ext p{margin:4px 0 8px;color:var(--lb-muted);font-size:12.5px}
.lb-ext-body{grid-column:1/-1;margin-top:4px;padding-top:14px;border-top:1px solid var(--lb-line)}
.lb-meter{height:6px;border-radius:6px;background:#212736;overflow:hidden}.lb-meter>i{display:block;height:100%;background:linear-gradient(90deg,var(--lb-gold2),var(--lb-gold));border-radius:6px}
.lb-savebar{position:sticky;bottom:-80px;margin:22px -6px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:14px;border:1px solid rgba(217,178,106,.4);background:rgba(22,26,35,.96);box-shadow:0 12px 40px rgba(0,0,0,.45);backdrop-filter:blur(8px)}
.lb-empty{padding:26px;text-align:center;color:var(--lb-dim);border:1px dashed var(--lb-line2);border-radius:var(--lb-r)}
.lb-result{margin-top:10px;padding:9px 12px;border-radius:10px;font-size:12.5px;background:var(--lb-panel2);border:1px solid var(--lb-line)}
.lb-result.ok{border-color:rgba(73,210,155,.35);color:var(--lb-ok)}.lb-result.bad{border-color:rgba(243,124,124,.35);color:var(--lb-bad)}
.lb-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(16px);opacity:0;pointer-events:none;padding:10px 16px;border-radius:12px;background:#1d2230;border:1px solid var(--lb-line2);box-shadow:0 10px 30px rgba(0,0,0,.45);font-size:13px;transition:opacity .2s,transform .2s;z-index:10060;max-width:min(560px,90vw)}
.lb-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}.lb-toast.bad{border-color:rgba(243,124,124,.5)}.lb-toast.ok{border-color:rgba(73,210,155,.45)}
.lb-spin{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:lbspin .8s linear infinite}
@keyframes lbspin{to{transform:rotate(360deg)}}
.lb-wiz{width:100%;max-width:820px;height:100%;overflow:auto;padding:34px 22px 40px;display:flex;flex-direction:column;gap:22px}
.lb-wiz-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.lb-steps{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.lb-step{display:grid;gap:7px;font-size:11.5px;color:var(--lb-dim);cursor:default}.lb-step i{display:block;height:4px;border-radius:4px;background:var(--lb-line2)}
.lb-step.done{color:var(--lb-muted);cursor:pointer}.lb-step.done i{background:var(--lb-gold2)}.lb-step.cur{color:var(--lb-text);font-weight:650}.lb-step.cur i{background:var(--lb-gold)}
.lb-wiz h1{margin:0;font-size:27px;letter-spacing:-.02em;line-height:1.25}.lb-wiz h1+p{margin:8px 0 0;color:var(--lb-muted);font-size:14px}
.lb-feature{display:grid;gap:8px;padding:18px;border-radius:var(--lb-r);background:var(--lb-panel);border:1px solid var(--lb-line)}
.lb-feature i{font-style:normal;font-size:22px}.lb-feature b{font-size:14px}.lb-feature span{color:var(--lb-muted);font-size:12.5px}
.lb-pick{position:relative;cursor:pointer;transition:border-color .15s,box-shadow .15s}
.lb-pick.is-on{border-color:var(--lb-gold);box-shadow:inset 0 0 0 1px var(--lb-gold),0 8px 26px rgba(217,178,106,.10)}
.lb-pick.is-off{cursor:not-allowed;opacity:.6}
.lb-check{position:absolute;top:14px;right:14px;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--lb-line2);display:grid;place-items:center;font-size:12px;color:var(--lb-ink)}
.lb-pick.is-on .lb-check{background:var(--lb-gold);border-color:var(--lb-gold)}
.lb-wiz-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;border-top:1px solid var(--lb-line);margin-top:auto}
.lb-sum{display:grid;gap:10px}.lb-sum-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:12px;background:var(--lb-panel);border:1px solid var(--lb-line)}
.lb-mv-box{background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:var(--lb-r);display:flex;flex-direction:column;overflow:hidden}
.lb-mv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px 14px;border-bottom:1px solid var(--lb-line);background:rgba(17,20,27,.92);flex:none}.lb-mv-bar .lb-input{flex:1;min-width:180px}
.lb-seg{display:inline-flex;border:1px solid var(--lb-line2);border-radius:10px;background:var(--lb-panel2);padding:2px;gap:2px}
.lb-seg-btn{appearance:none;border:0;background:transparent;color:var(--lb-muted);padding:6px 11px;border-radius:8px;font-size:12.5px;font-weight:550;cursor:pointer;white-space:nowrap}
.lb-seg-btn.is-on{background:var(--lb-gold);color:var(--lb-ink);font-weight:700}
.lb-mv-scroll{max-height:clamp(320px,56vh,620px);overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;scrollbar-gutter:stable;padding:12px 14px;background:rgba(10,12,17,.35)}
.lb-mv-list{display:flex;flex-direction:column;gap:8px}
.lb-mv-item{flex:none;background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:12px;overflow:hidden}
.lb-mv-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 14px;border-top:1px solid var(--lb-line);background:rgba(13,16,22,.6);font-size:12px;color:var(--lb-dim);flex:none}
.lb-mv-item.is-open{border-color:rgba(217,178,106,.45)}
.lb-mv-head{display:flex;align-items:center;gap:10px;padding:11px 14px;cursor:pointer;font-size:13px}
.lb-mv-head:hover{background:rgba(255,255,255,.02)}
.lb-mv-meta{color:var(--lb-dim);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap;flex:none}
.lb-mv-sum{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-mv-star{color:var(--lb-gold);margin-right:4px}
.lb-mv-body{padding:12px 14px 14px;border-top:1px solid var(--lb-line);display:grid;gap:10px;background:rgba(12,15,21,.45)}
.lb-mv-grid{display:grid;grid-template-columns:64px minmax(0,1fr);gap:6px 10px;font-size:12.5px;align-items:baseline}
.lb-mv-grid>span{color:var(--lb-dim);font-size:11.5px;font-weight:600}
.lb-mv-grid>div{min-width:0;word-break:break-word}
.lb-mv-raw{font-size:12px;color:var(--lb-muted)}
.lb-mv-raw>summary{cursor:pointer;color:var(--lb-dim);user-select:none}
.lb-mv-raw pre{margin:8px 0 0;padding:10px 12px;border-radius:9px;background:#0c0f15;border:1px solid var(--lb-line);white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto;font:12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--lb-text)}
@media (max-width:820px){
.lb-shell{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);min-height:0;overflow:hidden}
.lb-side{flex-direction:row;align-items:center;overflow-x:auto;padding:8px 10px;border-right:0;border-bottom:1px solid var(--lb-line)}
.lb-brand,.lb-side-foot{display:none}.lb-nav{width:auto;white-space:nowrap;padding:8px 11px}.lb-nav.is-active{box-shadow:inset 0 -2px 0 var(--lb-gold)}
.lb-top{padding:12px 16px}.lb-top p{display:none}.lb-content{padding:16px 14px 90px}.lb-hero{flex-direction:column;align-items:flex-start}
.lb-mv-scroll{max-height:52vh;padding:10px}
.lb-steps span{display:none}.lb-wiz{padding:20px 14px 28px}.lb-wiz h1{font-size:22px}.lb-ext{grid-template-columns:40px minmax(0,1fr)}.lb-ext>.lb-actions{grid-column:1/-1}}
`;

    // Shared shell for extension apps (in-realm overlay here; LibraLink plugins ship the same CSS in the SDK).
    const LIBRA_APP_SHELL_CSS = `
.libra-ext-app-overlay{position:fixed;inset:0;z-index:10020;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.72);backdrop-filter:blur(6px);font:14px/1.55 'Pretendard','Noto Sans KR',system-ui,-apple-system,'Segoe UI',sans-serif;color:#e8eaf0}
.libra-ext-app-overlay *{box-sizing:border-box}
.ext-app-win{--ext-accent:#d9b26a;width:min(1080px,100%);height:min(860px,100%);display:flex;flex-direction:column;background:#11141b;border:1px solid #2e3545;border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.55)}
.ext-app-hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #232836;background:linear-gradient(90deg,color-mix(in srgb,var(--ext-accent) 14%,transparent),transparent 60%)}
.ext-app-titlewrap{display:flex;align-items:center;gap:12px;min-width:0}
.ext-app-icon{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;font-size:20px;background:#161a23;border:1px solid #2e3545}
.ext-app-title{font-weight:700;font-size:15.5px}.ext-app-sub{font-size:12px;color:#9aa2b3}
.ext-app-hdr-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.ext-app-btn{appearance:none;padding:6px 11px;border-radius:9px;border:1px solid #2e3545;background:#161a23;color:#e8eaf0;font:inherit;font-size:12.5px;cursor:pointer}
.ext-app-btn:hover{background:#1b202b}.ext-app-btn.primary{background:var(--ext-accent);border-color:transparent;color:#151008;font-weight:700}
.ext-app-btn.is-active{border-color:var(--ext-accent);color:var(--ext-accent);background:color-mix(in srgb,var(--ext-accent) 12%,#161a23)}
.ext-app-badges{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px 0}
.ext-app-badge{padding:2px 9px;border-radius:999px;font-size:11.5px;border:1px solid #2e3545;color:#9aa2b3}
.ext-app-tabs{display:flex;gap:4px;padding:10px 14px 0;border-bottom:1px solid #232836;overflow-x:auto}
.ext-app-tab{appearance:none;padding:8px 13px;border:0;border-radius:9px 9px 0 0;background:transparent;color:#9aa2b3;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.ext-app-tab.is-active{color:#e8eaf0;box-shadow:inset 0 -2px 0 var(--ext-accent)}
.ext-app-body{flex:1;overflow:auto;padding:18px;min-height:0}
.ext-app-body.is-flush{padding:0;overflow:hidden;display:flex}
.ext-app-footer{padding:10px 18px;border-top:1px solid #232836;font-size:12px;color:#9aa2b3}
.ext-app-card{background:#161a23;border:1px solid #232836;border-radius:13px;padding:14px;margin-bottom:12px}
.ext-app-card h4{margin:0 0 10px;font-size:14px;font-weight:650}
.ext-app-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}
.ext-app-kpi{background:#161a23;border:1px solid #232836;border-radius:12px;padding:12px}
.ext-app-kpi-label{font-size:11.5px;color:#6b7386}.ext-app-kpi-val{font-size:20px;font-weight:700;margin-top:2px}
.ext-app-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed #232836;font-size:13px}.ext-app-row:last-child{border-bottom:0}.ext-app-row>span:last-child{color:#9aa2b3;text-align:right}
.ext-app-input,.ext-app-select{width:100%;padding:8px 11px;border-radius:9px;border:1px solid #2e3545;background:#0c0f15;color:#e8eaf0;font:inherit;font-size:13px;outline:none}
.ext-app-input:focus,.ext-app-select:focus{border-color:var(--ext-accent)}
.ext-app-btn-primary{background:var(--ext-accent);border-color:transparent;color:#151008;font-weight:700}
.ext-app-body .ext-app-sub{font-size:12.5px;color:#9aa2b3}
.ext-gauge{--pct:0%;--tone:var(--ext-accent);margin:10px 0}
.ext-gauge-top{display:flex;align-items:center;gap:7px;margin-bottom:6px;font-size:12.5px;min-height:20px}
.ext-gauge-name{color:#aab2c3;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ext-gauge-spacer{flex:1}
.ext-gauge-state{flex:none;padding:1px 8px;border-radius:999px;font-weight:700;font-size:11.5px;color:var(--tone);background:color-mix(in srgb,var(--tone) 15%,transparent);border:1px solid color-mix(in srgb,var(--tone) 42%,transparent)}
.ext-gauge-num{flex:none;font-variant-numeric:tabular-nums;font-weight:650;color:#e8eaf0;min-width:34px;text-align:right}
.ext-gauge-track{position:relative;height:9px;border-radius:999px;background:#0b0e14;border:1px solid #262c3a}
.ext-gauge-fill{position:absolute;top:0;bottom:0;left:0;width:var(--pct);border-radius:999px;background:var(--tone);transition:width .1s,left .1s,background .15s}
.ext-gauge.is-bipolar .ext-gauge-fill{left:min(50%,var(--pct));width:calc(max(50%,var(--pct)) - min(50%,var(--pct)))}
.ext-gauge.is-bipolar .ext-gauge-track::after{content:"";position:absolute;left:50%;top:-4px;bottom:-4px;width:1px;background:#3b4357}
.ext-gauge-track input[type=range]{-webkit-appearance:none;appearance:none;position:absolute;left:-7px;top:50%;width:calc(100% + 14px);height:24px;margin:-12px 0 0;padding:0;background:transparent;cursor:pointer}
.ext-gauge-track input[type=range]::-webkit-slider-runnable-track{height:24px;background:transparent}
.ext-gauge-track input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:5px;border-radius:50%;background:#f1f3f8;border:2px solid var(--tone);box-shadow:0 1px 5px rgba(0,0,0,.5)}
.ext-gauge-track input[type=range]::-moz-range-track{background:transparent}
.ext-gauge-track input[type=range]::-moz-range-thumb{width:11px;height:11px;border-radius:50%;background:#f1f3f8;border:2px solid var(--tone)}
.ext-gauge-track input[type=range]:focus-visible{outline:none}
.ext-gauge-track input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 40%,transparent)}
.ext-gauge-ends{display:flex;justify-content:space-between;margin-top:4px;font-size:10.5px;color:#5f677a}
.ext-gauge-sub{margin-top:4px;font-size:11.5px;color:#7d8597}
.ext-app-live{margin:10px 18px 0;padding:9px 12px 10px;border:1px solid #2a3142;border-radius:12px;background:#0e1219;font-size:12.5px}
.ext-app-live:empty{display:none}
.ext-app-live.is-run{border-color:color-mix(in srgb,var(--ext-accent) 55%,#2a3142);background:color-mix(in srgb,var(--ext-accent) 7%,#0e1219)}
.ext-live-hd{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.ext-live-label{font-weight:700;color:#d5dae4}
.ext-live-count{padding:0 8px;border-radius:999px;font-size:11px;color:#9aa2b3;border:1px solid #2e3545}
.ext-live-count.is-run{color:var(--ext-accent);border-color:color-mix(in srgb,var(--ext-accent) 55%,transparent)}
.ext-live-apply{margin-left:auto;padding:3px 10px;font-size:11.5px}
.ext-live-row{display:grid;grid-template-columns:16px minmax(0,auto) minmax(0,1fr) auto;align-items:center;gap:8px;padding:3px 0}
.ext-live-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ext-live-state{color:#8a93a6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ext-live-time{color:#8a93a6;font-variant-numeric:tabular-nums;white-space:nowrap}
.ext-live-row.is-ok .ext-live-ico{color:#4ade80}.ext-live-row.is-err .ext-live-ico{color:#f87171}.ext-live-row.is-err .ext-live-state{color:#fca5a5}
.ext-live-row.is-ok,.ext-live-row.is-err{opacity:.85}
.ext-live-dot{width:9px;height:9px;margin-left:3px;border-radius:50%;background:var(--ext-accent);animation:ext-live-pulse 1.2s ease-in-out infinite}
.ext-live-bar{position:relative;height:3px;margin:2px 0 5px 24px;border-radius:3px;background:#1d2230;overflow:hidden}
.ext-live-bar i{position:absolute;top:0;bottom:0;width:34%;border-radius:3px;background:var(--ext-accent);animation:ext-live-slide 1.4s ease-in-out infinite}
@keyframes ext-live-pulse{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1)}}
@keyframes ext-live-slide{0%{left:-34%}100%{left:100%}}
@media (prefers-reduced-motion:reduce){.ext-live-dot,.ext-live-bar i{animation:none}.ext-live-bar i{left:0;width:100%;opacity:.5}}
.ext-app-toast{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);padding:8px 14px;border-radius:10px;background:#1d2230;border:1px solid #2e3545;font-size:12.5px;opacity:0;transition:opacity .2s;pointer-events:none}
.ext-app-toast.is-on{opacity:1}
.ext-app-btn.danger{color:#f3a7a7;border-color:#5b2d35}.ext-app-btn.danger:hover{background:#26161b}
.ext-app-btn.danger-solid{background:#d4555b;border-color:transparent;color:#fff;font-weight:700}.ext-app-btn.danger-solid:hover{background:#c2474d}
.ext-app-btn.is-busy{opacity:.55;cursor:progress}.ext-app-btn:disabled{opacity:.55;cursor:not-allowed}
.ext-app-confirm{position:absolute;inset:0;z-index:4;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.62)}
.ext-app-confirm.is-on{display:flex}
.ext-app-confirm-card{width:min(400px,100%);background:#151922;border:1px solid #3b2e36;border-radius:14px;padding:18px;box-shadow:0 18px 44px rgba(0,0,0,.5)}
.ext-app-confirm-msg{margin:0 0 16px;font-size:13.5px;line-height:1.6;white-space:pre-line}
.ext-app-confirm-acts{display:flex;justify-content:flex-end;gap:8px}
.ext-win-ico{display:none}
.ext-app-live.is-idle{padding:6px 12px}
.ext-live-row.is-idle{display:flex;align-items:center;gap:8px;padding:0}
.ext-live-row.is-idle .ext-live-title{flex:0 1 auto;min-width:0}
.ext-live-row.is-idle .ext-live-state{flex:0 1 auto;min-width:0}
.ext-live-row.is-idle .ext-live-apply{margin-left:auto;flex:none}
.ext-set{max-width:760px;margin:0 auto}
.ext-set-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}.ext-set-top strong{font-size:14.5px}
.ext-set-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,240px);gap:14px;align-items:center;padding:10px 0;border-top:1px dashed #232836}
.ext-app-card h4+.ext-set-row{border-top:0;padding-top:2px}
.ext-set-row.is-wide{grid-template-columns:1fr;gap:8px}
.ext-set-label{font-size:13px;font-weight:600}.ext-set-desc{font-size:11.5px;color:#7d8597;margin-top:3px;line-height:1.5}
.ext-set-ctl{display:flex;justify-content:flex-end;min-width:0}.ext-set-row.is-wide .ext-set-ctl{justify-content:stretch}
.ext-set-ctl textarea.ext-app-input{min-height:64px;resize:vertical}
.ext-switch{position:relative;display:inline-block;width:40px;height:22px;flex:none}
.ext-switch input{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}
.ext-switch span{position:absolute;inset:0;border-radius:999px;background:#2a3040;transition:background .15s;pointer-events:none}
.ext-switch span::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#e8eaf0;transition:transform .15s}
.ext-switch input:checked+span{background:var(--ext-accent)}.ext-switch input:checked+span::after{transform:translateX(18px)}
.ext-switch input:focus-visible+span{box-shadow:0 0 0 3px color-mix(in srgb,var(--ext-accent) 45%,transparent)}
.ext-set-foot{margin:4px 2px 0}
@media (max-width:1000px){.ext-win-ico{display:inline}.ext-win-txt{display:none}}
@media (max-width:720px){.libra-ext-app-overlay{padding:0}.ext-app-win{border-radius:0;height:100%}.ext-app-hdr{padding:9px 10px 9px 12px;gap:8px}.ext-app-icon{display:none}.ext-app-titlewrap{flex:1 1 80px;min-width:80px}.ext-app-titlewrap>div{min-width:0}.ext-app-title{font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ext-app-hdr .ext-app-sub{display:none}.ext-app-hdr-actions{flex:0 1 auto;min-width:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.ext-app-hdr-actions::-webkit-scrollbar{display:none}.ext-app-hdr-actions .ext-app-btn{flex:none;white-space:nowrap;padding:6px 9px}.ext-win-ico{display:inline}.ext-win-txt{display:none}.ext-app-badges{padding:8px 12px 0}.ext-app-live{margin:8px 12px 0}.ext-app-tabs{padding:6px 8px 0}.ext-app-body{padding:12px}.ext-set-row{grid-template-columns:1fr;gap:8px}.ext-set-ctl{justify-content:flex-start}}
`;

    // Promise-based dialog (Utils.confirmEx / alertEx / promptEx).
    const showLibraDialogModal = (options = {}) => new Promise((resolve) => {
        const kind = String(options?.kind || 'confirm').trim().toLowerCase();
        const message = String(options?.message || '').trim();
        const confirmLabel = String(options?.confirmLabel || (kind === 'alert' ? '확인' : '진행')).trim() || '확인';
        const cancelLabel = String(options?.cancelLabel || '취소').trim() || '취소';
        const doc = getRootDoc();
        if (!doc?.body) {
            resolve(kind === 'alert' ? true : (kind === 'prompt' ? null : false));
            return;
        }
        doc.getElementById('libra-dialog')?.remove?.();
        const wrap = doc.createElement('div');
        wrap.id = 'libra-dialog';
        wrap.style.cssText = 'position:fixed;inset:0;z-index:10080;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,8,12,.6);backdrop-filter:blur(4px);font:14px/1.55 Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#e8eaf0';
        wrap.innerHTML = `
            <div style="width:min(440px,100%);background:#141821;border:1px solid #2e3545;border-radius:16px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.5)">
                <div style="white-space:pre-wrap;font-size:14px;margin-bottom:16px">${escapeHtml(message)}</div>
                ${kind === 'prompt' ? `<input data-dlg-input style="width:100%;box-sizing:border-box;margin-bottom:16px;padding:9px 12px;border-radius:10px;border:1px solid #2e3545;background:#0c0f15;color:#e8eaf0;font:inherit" value="${escapeHtml(options?.inputValue || '')}" placeholder="${escapeHtml(options?.inputPlaceholder || '')}">` : ''}
                <div style="display:flex;justify-content:flex-end;gap:8px">
                    ${kind === 'alert' ? '' : `<button data-dlg="cancel" style="padding:8px 14px;border-radius:10px;border:1px solid #2e3545;background:#1b202b;color:#e8eaf0;font:inherit;cursor:pointer">${escapeHtml(cancelLabel)}</button>`}
                    <button data-dlg="ok" style="padding:8px 14px;border-radius:10px;border:0;background:linear-gradient(180deg,#e6c27e,#c99c4f);color:#1b1408;font:inherit;font-weight:700;cursor:pointer">${escapeHtml(confirmLabel)}</button>
                </div>
            </div>`;
        const finish = (ok) => {
            const input = wrap.querySelector('[data-dlg-input]');
            wrap.remove();
            if (kind === 'prompt') resolve(ok ? String(input?.value ?? '') : null);
            else resolve(kind === 'alert' ? true : ok);
        };
        wrap.addEventListener('click', (ev) => {
            const btn = ev.target?.closest?.('[data-dlg]');
            if (btn) finish(btn.getAttribute('data-dlg') === 'ok');
            else if (ev.target === wrap && kind !== 'alert') finish(false);
        });
        wrap.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') finish(true);
            if (ev.key === 'Escape') finish(kind === 'alert');
        });
        doc.body.appendChild(wrap);
        try { (wrap.querySelector('[data-dlg-input]') || wrap.querySelector('[data-dlg="ok"]'))?.focus?.(); } catch (_) {}
    });


    // ══════════════════════════════════════════════════════════════
    // [GUI] LibraGUI — "처음 시작하기" wizard + hub (홈 · 장기기억 · 확장 · AI 연결 · 임베딩)
    //   Stateless HTML templates + one delegated event handler. Unsaved form values live in
    //   `state.form` so re-renders never lose what the user typed.
    // ══════════════════════════════════════════════════════════════
    const LibraGUI = (() => {
        const ROOT_ID = 'libra-root';
        const STYLE_ID = 'libra-root-style';
        const PAGES = [
            { id: 'home', icon: '◎', label: '홈', title: '홈', desc: 'LIBRA World Manager 상태 한눈에 보기' },
            { id: 'memory', icon: '❖', label: '장기기억', title: '장기기억', desc: '대화를 턴·에피소드 단위로 기억하고, 응답마다 필요한 기억을 불러옵니다' },
            { id: 'extensions', icon: '⬡', label: '확장', title: '확장', desc: '독립 플러그인이 장기기억과 AI 연결을 넘겨받아 기능을 더합니다' },
            { id: 'ai', icon: '✦', label: 'AI 연결', title: 'AI 연결', desc: '기억 요약과 확장 기능이 사용할 언어 모델' },
            { id: 'embed', icon: '⌬', label: '임베딩', title: '임베딩 연결', desc: '의미 기반 기억 검색에 쓰는 벡터 모델' }
        ];
        const WIZARD_STEPS = [
            { id: 'welcome', label: '시작' },
            { id: 'ai', label: 'AI 연결' },
            { id: 'embed', label: '임베딩' },
            { id: 'extensions', label: '확장 선택' },
            { id: 'finish', label: '설치 · 완료' }
        ];
        const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'];

        const state = {
            open: false,
            mode: 'hub',
            page: 'home',
            step: 0,
            form: null,
            extForms: {},
            expanded: '',
            picks: null,
            catalog: null,
            catalogLoading: false,
            extCandidates: null,
            extIpcInput: '',
            extRegInput: '',
            memStatus: null,
            memLoading: false,
            viewer: null,
            memSettingsOpen: false,
            memView: { filter: 'turns', search: '', favOnly: false, expandedId: '', editingId: '', editDraft: '', limit: 60, resetScroll: false, scrollToBottom: false },
            srDraft: null,
            srPreview: null,
            srScan: null,
            srStatus: '',
            regexState: null,
            araya: null,
            busy: {},
            results: {},
            models: {},
            reveal: {},
            importMode: 'migrate',
            install: null
        };
        let root = null;
        let toastTimer = null;
        let unsubKernel = null;
        let unsubLog = null;
        let renderQueued = false;

        const doc = () => getRootDoc();
        const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
        const getPath = (obj, path) => String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
        const setPath = (obj, path, value) => {
            const keys = String(path).split('.');
            let cur = obj;
            keys.slice(0, -1).forEach((k) => {
                if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
                cur = cur[k];
            });
            cur[keys[keys.length - 1]] = value;
        };
        const freshForm = () => {
            const f = clone({
                masterEnabled: CORE_CONFIG.masterEnabled,
                llm: CORE_CONFIG.llm,
                auxLlm: CORE_CONFIG.auxLlm,
                embed: CORE_CONFIG.embed,
                memory: CORE_CONFIG.memory,
                extensions: { promptBudgetTokens: CORE_CONFIG.extensions.promptBudgetTokens, hookTimeoutMs: CORE_CONFIG.extensions.hookTimeoutMs }
            });
            f.memory.sourceIgnoreTags = (CORE_CONFIG.memory.sourceIgnoreTags || []).join('\n');
            return f;
        };
        const SECTIONS = {
            ai: ['llm', 'auxLlm'],
            embed: ['embed'],
            memory: ['memory'],
            extensions: ['extensions']
        };
        const isDirty = (sectionKey) => (SECTIONS[sectionKey] || []).some((k) => {
            const live = k === 'extensions'
                ? { promptBudgetTokens: CORE_CONFIG.extensions.promptBudgetTokens, hookTimeoutMs: CORE_CONFIG.extensions.hookTimeoutMs }
                : CORE_CONFIG[k];
            return JSON.stringify(normalizeForCompare(state.form?.[k])) !== JSON.stringify(normalizeForCompare(live));
        });
        const normalizeForCompare = (obj) => {
            if (!obj || typeof obj !== 'object') return obj;
            const out = {};
            Object.keys(obj).sort().forEach((k) => {
                const v = obj[k];
                if (k === 'sourceIgnoreTags') {
                    out[k] = normalizeSourceIgnoreTags(v);
                } else {
                    out[k] = (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v.trim()))) ? Number(v) : v;
                }
            });
            return out;
        };
        const fmtTime = (ts) => {
            if (!ts) return '—';
            const d = new Date(ts);
            const pad = (n) => String(n).padStart(2, '0');
            return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };
        const fmtAgo = (ts) => {
            if (!ts) return '기록 없음';
            const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
            if (s < 60) return '방금 전';
            if (s < 3600) return `${Math.round(s / 60)}분 전`;
            if (s < 86400) return `${Math.round(s / 3600)}시간 전`;
            return `${Math.round(s / 86400)}일 전`;
        };
        const busy = (key) => state.busy[key] === true;
        const btn = (label, action, attrs = {}, cls = '') => {
            const extra = Object.entries(attrs).map(([k, v]) => ` data-${k}="${escapeHtml(v)}"`).join('');
            const isBusy = busy(`${action}:${attrs.profile || attrs.plugin || attrs.ext || attrs.section || ''}`);
            return `<button type="button" class="lb-btn ${cls}" data-action="${action}"${extra}${isBusy || attrs.disabled === true ? ' disabled' : ''}>${isBusy ? '<span class="lb-spin"></span>' : ''}${label}</button>`;
        };
        const pill = (text, kind = '') => `<span class="lb-pill ${kind}">${escapeHtml(text)}</span>`;
        const resultBox = (key) => {
            const r = state.results[key];
            if (!r) return '';
            return `<div class="lb-result ${r.ok ? 'ok' : 'bad'}">${escapeHtml(r.text)}</div>`;
        };

        // ── Form controls ──
        const fieldText = (path, label, opts = {}) => {
            const value = getPath(state.form, path) ?? '';
            const type = opts.secret && !state.reveal[path] ? 'password' : (opts.type || 'text');
            const list = opts.datalist ? ` list="lb-dl-${escapeHtml(path.replace(/\./g, '-'))}"` : '';
            const input = `<input class="lb-input" type="${type}" data-bind="${escapeHtml(path)}" value="${escapeHtml(value)}" placeholder="${escapeHtml(opts.placeholder || '')}" autocomplete="off" spellcheck="false"${list}${opts.min !== undefined ? ` min="${opts.min}"` : ''}${opts.max !== undefined ? ` max="${opts.max}"` : ''}${opts.step !== undefined ? ` step="${opts.step}"` : ''}>`;
            const reveal = opts.secret ? `<button type="button" class="lb-icon-btn" data-action="reveal" data-path="${escapeHtml(path)}" title="표시/숨기기">${state.reveal[path] ? '🙈' : '👁'}</button>` : '';
            const extraBtn = opts.after || '';
            const dl = opts.datalist ? `<datalist id="lb-dl-${escapeHtml(path.replace(/\./g, '-'))}">${opts.datalist.map(m => `<option value="${escapeHtml(m)}"></option>`).join('')}</datalist>` : '';
            return `<div class="lb-field"><label>${escapeHtml(label)}</label><div class="lb-inline">${input}${reveal}${extraBtn}</div>${dl}${opts.help ? `<div class="lb-help">${opts.help}</div>` : ''}</div>`;
        };
        const fieldSelect = (path, label, options = [], opts = {}) => {
            const value = String(getPath(state.form, path) ?? '');
            const html = options.map(o => `<option value="${escapeHtml(o.value)}"${String(o.value) === value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('');
            return `<div class="lb-field"><label>${escapeHtml(label)}</label><select class="lb-select" data-bind="${escapeHtml(path)}" data-rerender="1">${html}</select>${opts.help ? `<div class="lb-help">${opts.help}</div>` : ''}</div>`;
        };
        const fieldSwitch = (path, title, desc = '', opts = {}) => {
            const checked = opts.checked !== undefined ? opts.checked : getPath(state.form, path) === true;
            const bind = opts.action ? `data-action-change="${escapeHtml(opts.action)}"` : `data-bind="${escapeHtml(path)}" data-rerender="1"`;
            return `<label class="lb-switch"><span><b>${escapeHtml(title)}</b>${desc ? `<small>${escapeHtml(desc)}</small>` : ''}</span><input type="checkbox" ${bind}${checked ? ' checked' : ''}><span class="lb-track"></span></label>`;
        };

        const providerInfo = (id) => PROVIDER_CATALOG.find(p => p.id === canonicalProvider(id)) || PROVIDER_CATALOG.find(p => p.id === id) || null;
        const llmProfileForm = (base, profileKey) => {
            const prof = state.form[base] || {};
            const info = providerInfo(prof.provider);
            const keyless = Boolean(info?.keyless) || providerAllowsEmptyKey(canonicalProvider(prof.provider));
            const isRisuAux = canonicalProvider(prof.provider) === 'risuai_aux';
            const risuAuxAvailable = AIConnection.isRisuAuxAvailable();
            const models = state.models[profileKey] || [];
            return `
                <div class="lb-form">
                    <div class="lb-row">
                        ${fieldSelect(`${base}.provider`, '제공자', AIConnection.catalog('llm').map(p => ({ value: p.id, label: p.label })))}
                        ${isRisuAux
                            ? fieldSelect(`${base}.risuMode`, 'RisuAI 요청 모드 (LLM mode)', RISU_LLM_MODES.map(m => ({ value: m, label: RISU_LLM_MODE_LABELS[m] || m })))
                            : fieldText(`${base}.model`, '모델', {
                                placeholder: 'gpt-4o-mini',
                                datalist: models,
                                after: btn('목록', 'list-models', { profile: profileKey }, 'sm ghost')
                            })}
                    </div>
                    ${isRisuAux ? `
                    ${risuAuxAvailable
                        ? '<div class="lb-help">RisuAI 설정의 보조 모델(<code>runLLMModel</code>)을 그대로 사용합니다. 별도 API 키가 필요 없습니다.</div>'
                        : '<div class="lb-result bad">현재 호스트에서 risuai.runLLMModel API를 사용할 수 없습니다. RisuAI @api 3.0 환경인지 확인하세요.</div>'}
                    ${prof.risuMode === 'custom' ? fieldText(`${base}.risuCustomMode`, '사용자 지정 모드 이름', { placeholder: 'otherAx' }) : ''}
                    <div class="lb-row">
                        ${fieldText(`${base}.risuStaticModel`, '고정 모델 지정 (staticModel · 선택)', { placeholder: '비워두면 RisuAI 설정 모델 사용' })}
                        ${fieldText(`${base}.timeout`, '타임아웃 (ms)', { type: 'number', min: 5000, max: 300000, step: 1000 })}
                    </div>
                    ${fieldSwitch(`${base}.allowPlugins`, '플러그인 훅 허용 (allowPlugins)', '보통 꺼두세요. RisuAI 플러그인 처리가 필요할 때만 켭니다.')}` : `
                    ${fieldText(`${base}.url`, '엔드포인트 URL', { placeholder: info?.placeholder || '비워두면 기본 주소', help: '비워두면 제공자 기본 주소를 사용합니다.' })}
                    ${keyless ? '' : fieldText(`${base}.key`, 'API 키', { secret: true, placeholder: 'sk-…' })}
                    <div class="lb-row">
                        ${fieldText(`${base}.temp`, '온도', { type: 'number', min: 0, max: 2, step: 0.05 })}
                        ${fieldText(`${base}.maxCompletionTokens`, '최대 출력 토큰', { type: 'number', min: 16, step: 1 })}
                        ${fieldText(`${base}.timeout`, '타임아웃 (ms)', { type: 'number', min: 1000, step: 1000 })}
                        ${fieldSelect(`${base}.reasoningEffort`, '추론 강도', REASONING_EFFORTS.map(v => ({ value: v, label: v === 'none' ? '사용 안 함' : v })))}
                    </div>`}
                    <div class="lb-actions">${btn('연결 테스트', 'test-llm', { profile: profileKey })}${!isRisuAux && risuAuxAvailable ? btn('RisuAI 보조 모델 바로 쓰기', 'use-risu-aux', { profile: profileKey, base }, 'ghost') : ''}</div>
                    ${resultBox(`llm:${profileKey}`)}
                </div>`;
        };
        const embedForm = () => {
            const prof = state.form.embed || {};
            const info = providerInfo(prof.provider);
            const keyless = Boolean(info?.keyless) || providerAllowsEmptyKey(canonicalProvider(prof.provider));
            return `
                <div class="lb-form">
                    <div class="lb-row">
                        ${fieldSelect('embed.provider', '제공자', AIConnection.catalog('embed').map(p => ({ value: p.id, label: p.label })))}
                        ${fieldText('embed.model', '모델', { placeholder: 'text-embedding-3-small' })}
                    </div>
                    ${fieldText('embed.url', '엔드포인트 URL', { placeholder: info?.placeholder || '비워두면 기본 주소' })}
                    ${keyless ? '' : fieldText('embed.key', 'API 키', { secret: true, placeholder: 'sk-…' })}
                    ${fieldText('embed.timeout', '타임아웃 (ms)', { type: 'number', min: 1000, step: 1000 })}
                    <div class="lb-actions">${btn('연결 테스트', 'test-embed', { profile: 'embed' })}</div>
                    ${resultBox('embed')}
                </div>`;
        };
        const savebar = (sectionKey) => (isDirty(sectionKey) ? `
            <div class="lb-savebar">
                <span>저장하지 않은 변경 사항이 있습니다.</span>
                <span class="lb-actions">${btn('되돌리기', 'revert', { section: sectionKey }, 'ghost')}${btn('저장', 'save', { section: sectionKey }, 'primary')}</span>
            </div>` : '');

        // ── Data loaders ──
        const loadMemStatus = async (force = false) => {
            if (state.memLoading || (state.memStatus && state.viewer && !force)) return;
            state.memLoading = true;
            try {
                const [status, scope, viewer] = await Promise.all([
                    LongTermMemory.getStatus(),
                    LongTermMemory.resolveScope(false).catch(() => null),
                    LongTermMemory.getViewerData({ fresh: force, syncLive: true }).catch(() => null)
                ]);
                state.memStatus = { ...status, label: scope?.label || '', hasChat: Boolean(scope?.chat), at: Date.now() };
                if (viewer) state.viewer = viewer;
            } catch (err) {
                state.memStatus = { ok: false, error: String(err?.message || err) };
            } finally {
                state.memLoading = false;
                requestRender();
            }
        };
        const loadAraya = async () => {
            try { state.araya = await LongTermMemory.getArayaStatus(); } catch (_) { state.araya = null; }
            requestRender();
        };
        const loadRegexState = async (force = false) => {
            try { state.regexState = await LongTermMemory.getRegexState({ force }); } catch (_) { state.regexState = null; }
            requestRender();
        };
        const loadCatalog = async (refresh = false) => {
            if (state.catalogLoading || (state.catalog && !refresh)) return;
            state.catalogLoading = true;
            requestRender();
            try {
                const [catRes, extRes] = await Promise.all([
                    Installer.listCatalog({ refresh }),
                    Installer.listExternalCandidates().catch(() => null)
                ]);
                state.catalog = catRes;
                if (extRes) state.extCandidates = extRes;
                if (!state.picks) {
                    state.picks = new Set(state.catalog.items.filter(i => i.recommended && i.installable && !i.installed).map(i => i.pluginName));
                    (CORE_CONFIG.setup.selected || []).forEach(n => state.picks.add(n));
                }
            } catch (err) {
                state.catalog = { items: [], source: 'error', error: String(err?.message || err) };
            } finally {
                state.catalogLoading = false;
                requestRender();
            }
        };

        // ── Pages ──
        const statusDot = (ready) => `<span class="lb-dot ${ready ? 'ok' : 'warn'}"></span>`;
        const renderSidebar = () => {
            const ai = AIConnection.getStatus();
            const exts = ExtensionKernel.list();
            const dots = {
                home: CORE_CONFIG.masterEnabled ? 'ok' : 'bad',
                memory: CORE_CONFIG.memory.enabled ? 'ok' : 'warn',
                extensions: exts.length ? 'ok' : '',
                ai: ai.primary.ready ? 'ok' : 'warn',
                embed: ai.embed.ready ? 'ok' : 'warn'
            };
            return `
                <nav class="lb-side">
                    <div class="lb-brand"><div class="lb-mark">⚖</div><div><b>LIBRA</b><small>World Manager · v${escapeHtml(LIBRA_CORE_VERSION)}</small></div></div>
                    ${PAGES.map(p => `<button type="button" class="lb-nav${state.page === p.id ? ' is-active' : ''}" data-action="nav" data-page="${p.id}"><i>${p.icon}</i><span>${escapeHtml(p.label)}</span><span class="lb-dot ${dots[p.id] || ''}"></span></button>`).join('')}
                    <div class="lb-side-foot">
                        <button type="button" class="lb-btn sm ghost" data-action="open-wizard">처음 시작하기 다시 열기</button>
                        <span>코어 ${escapeHtml(LIBRA_CORE_VERSION)} · LibraLink v${LIBRA_LINK_PROTOCOL}</span>
                    </div>
                </nav>`;
        };

        const renderHome = () => {
            const ai = AIConnection.getStatus();
            const ms = state.memStatus;
            const exts = ExtensionKernel.list();
            const inj = MemoryState.lastInjection;
            const log = ActivityLog.list(10);
            const kindIcon = { ok: '✓', error: '!', llm: '✦', embed: '⌬', ext: '⬡', stage: '…', inject: '↳', info: '·' };
            if (!ms) void loadMemStatus();
            return `
                ${CORE_CONFIG.setup.completed ? '' : `<div class="lb-banner"><span><b>처음 시작하기를 마치지 않았습니다.</b><br><span class="lb-sub">AI 연결과 사용할 확장을 고르면 LIBRA가 바로 작동합니다.</span></span>${btn('계속하기', 'open-wizard', {}, 'primary')}</div>`}
                <div class="lb-hero">
                    <div><h2>${CORE_CONFIG.masterEnabled ? 'LIBRA가 대화를 기억하고 있습니다' : 'LIBRA가 꺼져 있습니다'}</h2>
                    <p>${ms?.hasChat ? `현재 채팅 · ${escapeHtml(ms.label || '이름 없음')}` : '채팅을 열면 해당 채팅의 장기기억이 표시됩니다.'}</p></div>
                    <label class="lb-switch lb-power"><span><b>${CORE_CONFIG.masterEnabled ? '켜짐' : '꺼짐'}</b></span><input type="checkbox" data-action-change="toggle-master"${CORE_CONFIG.masterEnabled ? ' checked' : ''}><span class="lb-track"></span></label>
                </div>
                <div class="lb-grid">
                    <div class="lb-card click" data-action="nav" data-page="memory">
                        <div class="lb-card-head"><span class="lb-kicker">장기기억</span>${CORE_CONFIG.memory.enabled ? pill('작동 중', 'ok') : pill('꺼짐', 'warn')}</div>
                        <div class="lb-stat">${ms?.ok ? Number(ms.totalTurns || 0) : '—'}<small>턴</small></div>
                        <div class="lb-sub">${ms?.ok ? `요약 ${ms.summarizedTurns} · 에피소드 ${ms.episodes} · 벡터 ${ms.vectors}` : (state.memLoading ? '불러오는 중…' : '채팅 없음')}</div>
                    </div>
                    <div class="lb-card click" data-action="nav" data-page="ai">
                        <div class="lb-card-head"><span class="lb-kicker">AI 연결</span>${ai.primary.ready ? pill('연결됨', 'ok') : pill('설정 필요', 'warn')}</div>
                        <div class="lb-stat" style="font-size:18px">${escapeHtml(providerInfo(ai.primary.provider)?.label || ai.primary.provider || '—')}</div>
                        <div class="lb-sub">${escapeHtml(ai.primary.model || '모델 미지정')}${ai.aux.enabled ? ` · 보조 ${escapeHtml(ai.aux.model || ai.aux.provider)}` : ''}</div>
                    </div>
                    <div class="lb-card click" data-action="nav" data-page="embed">
                        <div class="lb-card-head"><span class="lb-kicker">임베딩</span>${ai.embed.ready ? pill('연결됨', 'ok') : pill('미사용', 'warn')}</div>
                        <div class="lb-stat" style="font-size:18px">${escapeHtml(providerInfo(ai.embed.provider)?.label || ai.embed.provider || '—')}</div>
                        <div class="lb-sub">${ai.embed.ready ? escapeHtml(ai.embed.model) : '키워드 기반 회상만 사용 중'}</div>
                    </div>
                    <div class="lb-card click" data-action="nav" data-page="extensions">
                        <div class="lb-card-head"><span class="lb-kicker">확장</span>${exts.length ? pill(`${exts.filter(e => e.enabled).length}개 활성`, 'ok') : pill('없음')}</div>
                        <div class="lb-stat">${exts.length}<small>개 연결</small></div>
                        <div class="lb-sub">${exts.length ? exts.slice(0, 4).map(e => escapeHtml(e.name)).join(' · ') : '확장 탭에서 GitHub 카탈로그를 둘러보세요'}</div>
                    </div>
                </div>
                <div class="lb-grid two" style="margin-top:14px">
                    <div class="lb-card">
                        <div class="lb-card-head"><h3>최근 컨텍스트 주입</h3>${inj ? pill(fmtAgo(inj.at)) : ''}</div>
                        ${inj ? `<dl class="lb-kv">
                            <dt>장기기억</dt><dd>${Number(inj.memoryChars || 0).toLocaleString()}자</dd>
                            <dt>확장 기여</dt><dd>${inj.extensions.length}건 · ${Number(inj.extensionTokens || 0).toLocaleString()} 토큰</dd>
                            <dt>고정(archive) / 실시간(live)</dt><dd>${Number(inj.staticChars || 0).toLocaleString()} / ${Number(inj.liveChars || 0).toLocaleString()}자</dd>
                            <dt>처리 시간</dt><dd>${Number(inj.durationMs || 0)}ms</dd>
                            ${inj.omittedCount > 0 ? `<dt>컨텍스트 커터</dt><dd>오래된 메시지 ${Number(inj.omittedCount)}개 제외${inj.cacheFrozen ? ' · 캐시 유지(동결)' : ''}</dd>` : ''}
                            ${inj.skipped?.length ? `<dt>예산 초과 제외</dt><dd>${inj.skipped.length}건</dd>` : ''}
                        </dl>` : '<div class="lb-empty">아직 이번 세션에서 응답을 생성하지 않았습니다.</div>'}
                    </div>
                    <div class="lb-card">
                        <div class="lb-card-head"><h3>최근 활동</h3>${btn('지금 동기화', 'mem-sync', {}, 'sm')}</div>
                        ${log.length ? `<div class="lb-log">${log.map(e => `<div class="lb-log-item"><time>${fmtTime(e.at)}</time><span class="${e.kind === 'error' ? 'lb-pill bad' : 'lb-dim'}" style="padding:0;border:0;background:none">${kindIcon[e.kind] || '·'}</span><span>${escapeHtml(e.label)}</span></div>`).join('')}</div>` : '<div class="lb-empty">기록된 활동이 없습니다.</div>'}
                    </div>
                </div>
                <div class="lb-card" style="margin-top:14px">
                    <div class="lb-card-head">
                        <h3>📖 통합 책장 플로팅바 · 런치패드 ${LibraBookDock.getState().enabled && !LibraBookDock.getState().mounted ? pill('미마운트 · 다시 표시 클릭', 'warn') : ''}</h3>
                        <div class="lb-actions">${btn('🔄 다시 표시', 'dock-refresh', {}, 'sm ghost')}${btn('📖 책장 열기', 'dock-open-launchpad', {}, 'sm primary')}${btn('위치 초기화', 'dock-reset-pos', {}, 'sm ghost')}</div>
                    </div>
                    <p class="lb-sub">본체와 모든 확장의 빠른 버튼을 한곳에 모으는 이동식 플로팅바입니다. <code>⋮⋮</code> 손잡이를 끌어 원하는 위치로 옮기고, <b>📖 책장</b>을 누르면 책장을 펼치며 런치패드가 열립니다.</p>
                    <label class="lb-switch" style="margin-top:8px"><span><b>통합 책장 플로팅바 표시</b><small>끄면 화면의 플로팅바만 숨기며, 허브에서 책장은 계속 열 수 있습니다</small></span><input type="checkbox" data-action-change="toggle-book-dock"${LibraBookDock.getState().enabled ? ' checked' : ''}><span class="lb-track"></span></label>
                </div>
                ${(() => {
                    const ps = LibraPermissions.getState();
                    const permBadges = ps.required.map(p => pill(`${p.label}: ${p.granted === true ? '허용' : (p.granted === false ? '거부' : '대기')}`, p.granted === true ? 'ok' : (p.granted === false ? 'bad' : ''))).join(' ');
                    return `
                <div class="lb-card" style="margin-top:14px">
                    <div class="lb-card-head">
                        <h3>🔐 플러그인 권한 ${ps.allGranted ? pill('모두 허용됨', 'ok') : pill(`미허용 ${ps.denied.length}건`, 'warn')}</h3>
                        <div class="lb-actions">${btn('권한 일괄 요청', 'perms-request-all', {}, 'sm primary')}</div>
                    </div>
                    <p class="lb-sub">LIBRA 본체가 플러그인 등록 시점에 필요한 RisuAI 권한(DB 읽기/쓰기, 호스트 화면, 요청/응답 훅)을 한 번에 요청합니다.</p>
                    <div class="lb-actions" style="margin-top:8px;flex-wrap:wrap;gap:6px">${permBadges}</div>
                </div>`;
                })()}`;
        };

        const AXIS_LABELS = Object.freeze({ E: '인물', W: '세계', N: '사건', P: '목표' });
        const isMissingTurn = (r) => Boolean(
            r && !r.muted && !r.locked && (
                !r.packet
                || r.packet.source === 'none'
                || (!r.packet.s && !['E', 'W', 'N', 'P'].some(a => (r.packet.axes?.[a] || []).length > 0))
                || Boolean(r.packet.partial)
            )
        );
        const renderAxisGrid = (pairs = [], pkt = null) => {
            const rows = [];
            for (const [label, val] of pairs) {
                if (val) rows.push(`<span>${escapeHtml(label)}</span><div>${escapeHtml(val)}</div>`);
            }
            for (const ax of ['E', 'W', 'N', 'P']) {
                for (const it of (pkt?.axes?.[ax] || [])) {
                    const key = typeof it === 'string' ? '' : String(it?.key || '').trim();
                    const text = typeof it === 'string' ? it : String(it?.text || '').trim();
                    rows.push(`<span>${escapeHtml(AXIS_LABELS[ax])}</span><div>${key ? `<b>${escapeHtml(key)}</b> ` : ''}${escapeHtml(text)}</div>`);
                }
            }
            return rows.length
                ? `<div class="lb-mv-grid">${rows.join('')}</div>`
                : '<div class="lb-sub">아직 분석된 4축 기억이 없습니다.</div>';
        };
        const renderPacketEditor = (id, isEp) => `
            <div class="lb-form">
                <textarea class="lb-textarea lb-mono" data-mem-edit-input="1" placeholder="S: 요약&#10;LOC: 장소 | TIME: 시각 | CAST: 인물&#10;E: 인물.속성 | 상태">${escapeHtml(state.memView.editDraft)}</textarea>
                <div class="lb-actions">
                    ${btn('저장 · 잠금', 'mem-save-pkt', { id, ep: isEp ? '1' : '0' }, 'primary sm')}
                    ${btn('취소', 'mem-cancel-edit', { id }, 'ghost sm')}
                </div>
            </div>`;
        const renderTurnRow = (r, scoresById = {}) => {
            const pkt = r.packet || { source: 'none', s: '', loc: '', time: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } };
            const mv = state.memView;
            const open = mv.expandedId === r.id;
            const editing = open && mv.editingId === r.id;
            const sc = scoresById[r.id];
            const tRaw = r.computedTime?.display || pkt.time || '';
            const t = tRaw === '불명' ? '' : tRaw;
            const meta = `${r.origin === 'inherited' ? '이어받음' : `T${Number(r.turnIdx || 0)}`}${t ? ` · ${escapeHtml(t)}` : ''}`;
            const summary = pkt.s || String(r.cleanU || r.cleanA || '').replace(/\s+/g, ' ').trim().slice(0, 90) || '(요약 없음)';
            const tags = [
                r.locked ? pill('잠금', 'ok') : '',
                r.muted ? pill('제외됨') : '',
                !r.muted && sc?.selected ? pill(`주입 ${Number(sc.score || 0).toFixed(2)}`, 'ok') : '',
                !r.muted && r.hasVector ? pill('벡터', 'blue') : '',
                !r.muted && pkt.source === 'none' ? pill('미기억', 'warn') : (!r.muted && pkt.partial ? pill('일부만', 'warn') : '')
            ].filter(Boolean).join('');
            const body = open ? (editing
                ? renderPacketEditor(r.id, false)
                : `${renderAxisGrid([['시각', t], ['장소', pkt.loc], ['등장', (pkt.cast || []).join(', ')], ['해결됨', (pkt.resolved || []).join(', ')]], pkt)}
                    <details class="lb-mv-raw"><summary>원문 보기</summary><pre>${escapeHtml(`U: ${r.cleanU || ''}\n\nA: ${r.cleanA || ''}`)}</pre></details>
                    <div class="lb-actions">
                        ${btn(r.favorite ? '★ 고정 해제' : '☆ 고정', 'mem-fav', { id: r.id, ep: '0' }, 'sm')}
                        ${btn('편집', 'mem-edit', { id: r.id, ep: '0' }, 'sm')}
                        ${r.locked
                            ? btn('잠금 해제', 'mem-lock', { id: r.id, ep: '0' }, 'sm')
                            : btn('다시 분석', 'mem-reanalyze', { id: r.id }, 'sm')}
                        ${r.origin === 'inherited'
                            ? btn('삭제', 'mem-del', { id: r.id, ep: '0' }, 'sm danger ghost')
                            : btn(r.muted ? '다시 기억하기' : '기억에서 빼기', 'mem-mute', { id: r.id, ep: '0' }, r.muted ? 'sm' : 'sm danger ghost')}
                    </div>`) : '';
            return `
                <div class="lb-mv-item${open ? ' is-open' : ''}">
                    <div class="lb-mv-head" data-action="mem-toggle" data-id="${escapeHtml(r.id)}">
                        <span class="lb-mv-meta">${meta}</span>
                        <span class="lb-mv-sum">${r.favorite ? '<span class="lb-mv-star">★</span>' : ''}${escapeHtml(summary)}</span>
                        ${tags}
                    </div>
                    ${open ? `<div class="lb-mv-body">${body}</div>` : ''}
                </div>`;
        };
        const renderEpisodeRow = (ep) => {
            const pkt = ep.packet || { source: 'llm', s: '', loc: '', time: '', cast: [], resolved: [], axes: { E: [], W: [], N: [], P: [] } };
            const mv = state.memView;
            const open = mv.expandedId === ep.id;
            const editing = open && mv.editingId === ep.id;
            const meta = `EP${Number(ep.seq || 0)} · T${Number(ep.startTurnIdx || 0)}~${Number(ep.endTurnIdx || 0)}`;
            const tags = [
                ep.locked ? pill('잠금', 'ok') : '',
                ep.muted ? pill('제외됨') : '',
                ep.origin === 'inherited' ? pill('이어받음') : ''
            ].filter(Boolean).join('');
            const body = open ? (editing
                ? renderPacketEditor(ep.id, true)
                : `${renderAxisGrid([['기간', ep.timeRange], ['장소', pkt.loc], ['등장', (pkt.cast || []).join(', ')], ['해결됨', (pkt.resolved || []).join(', ')]], pkt)}
                    <div class="lb-actions">
                        ${btn(ep.favorite ? '★ 고정 해제' : '☆ 고정', 'mem-fav', { id: ep.id, ep: '1' }, 'sm')}
                        ${btn('편집', 'mem-edit', { id: ep.id, ep: '1' }, 'sm')}
                        ${ep.locked
                            ? btn('잠금 해제', 'mem-lock', { id: ep.id, ep: '1' }, 'sm')
                            : btn('다시 묶기', 'mem-resum', { id: ep.id }, 'sm')}
                        ${ep.origin === 'inherited'
                            ? btn('삭제', 'mem-del', { id: ep.id, ep: '1' }, 'sm danger ghost')
                            : btn(ep.muted ? '다시 기억하기' : '기억에서 빼기', 'mem-mute', { id: ep.id, ep: '1' }, ep.muted ? 'sm' : 'sm danger ghost')}
                    </div>`) : '';
            return `
                <div class="lb-mv-item${open ? ' is-open' : ''}">
                    <div class="lb-mv-head" data-action="mem-toggle" data-id="${escapeHtml(ep.id)}">
                        <span class="lb-mv-meta">${escapeHtml(meta)}</span>
                        <span class="lb-mv-sum">${ep.favorite ? '<span class="lb-mv-star">★</span>' : ''}${escapeHtml(pkt.s || '(요약 없음)')}</span>
                        ${tags}
                    </div>
                    ${open ? `<div class="lb-mv-body">${body}</div>` : ''}
                </div>`;
        };
        const getFilteredViewerItems = () => {
            const v = state.viewer;
            const mv = state.memView;
            const lim = Math.max(20, Number(mv.limit || 60));
            if (!v || !v.hasChat) return { v, items: [], shown: 0, total: 0, lim, scoresById: {}, emptyText: '' };
            const q = String(mv.search || '').trim().toLowerCase();
            const has = (hay) => !q || String(hay || '').toLowerCase().includes(q);
            const packetSearchText = (p) => {
                if (!p) return '';
                const axesText = ['E', 'W', 'N', 'P'].flatMap(ax => (p.axes?.[ax] || []).map(it => `${it?.key || ''} ${it?.text || ''}`)).join('\n');
                return `${p.s || ''}\n${p.loc || ''}\n${p.time || ''}\n${(p.cast || []).join(' ')}\n${axesText}`;
            };
            const inj = MemoryState.lastInjection;
            const scoresById = (inj?.chatKey && inj.chatKey === v.chatKey && inj?.memoryStats?.scoresById) ? inj.memoryStats.scoresById : {};
            const items = mv.filter === 'episodes'
                ? [...(v.episodes || [])].reverse().filter((ep) => (!mv.favOnly || ep.favorite) && has(`${ep.timeRange || ''}\n${packetSearchText(ep.packet)}`))
                : (v.records || [])
                    .filter((r) => (!mv.favOnly || r.favorite) && (mv.filter !== 'missing' || isMissingTurn(r)) && has(`${r.cleanU || ''}\n${r.cleanA || ''}\n${r.computedTime?.display || ''}\n${packetSearchText(r.packet)}`))
                    .sort((a, b) => (b.turnIdx - a.turnIdx) || (b.updatedAt - a.updatedAt));
            const emptyText = items.length ? '' : (q
                ? `‘${mv.search.trim()}’와 일치하는 기억이 없습니다.`
                : mv.favOnly
                    ? '고정(★)한 기억이 없습니다.'
                    : mv.filter === 'episodes'
                        ? '아직 묶인 에피소드가 없습니다.'
                        : mv.filter === 'missing'
                            ? '요약되지 않은 턴이 없습니다.'
                            : '아직 기록된 기억이 없습니다.');
            return { v, items, shown: Math.min(items.length, lim), total: items.length, lim, scoresById, emptyText };
        };
        const formatViewerCount = (info) => {
            if (!info?.v) return '불러오는 중…';
            if (!info.v.hasChat) return '열린 채팅 없음';
            return `표시 ${info.shown} / 전체 ${info.total}`;
        };
        const renderMemoryViewerList = (info = getFilteredViewerItems()) => {
            const v = info.v;
            if (!v) return '<div class="lb-empty"><span class="lb-spin"></span> 기억 목록을 불러오는 중…</div>';
            if (!v.hasChat) return '<div class="lb-empty">채팅을 열면 해당 채팅의 장기기억 기록이 여기에 표시됩니다.</div>';
            if (!info.items.length) return `<div class="lb-empty">${escapeHtml(info.emptyText)}</div>`;
            const mv = state.memView;
            const rows = info.items.slice(0, info.lim).map(it => (mv.filter === 'episodes' ? renderEpisodeRow(it) : renderTurnRow(it, info.scoresById))).join('');
            return `${rows}${info.items.length > info.lim ? `<div style="margin-top:6px">${btn(`${info.items.length - info.lim}개 더 보기`, 'mem-more', {}, 'ghost sm')}</div>` : ''}`;
        };
        const renderMemoryViewer = () => {
            const info = getFilteredViewerItems();
            const v = info.v;
            const mv = state.memView;
            const totalTurns = v?.records?.length || 0;
            const totalEps = v?.episodes?.length || 0;
            const missingCnt = v?.records ? v.records.filter(isMissingTurn).length : 0;
            return `
                <div class="lb-sec">
                    <div><h2>기억 뷰어</h2><p>저장된 턴 요약·4축 기억·에피소드를 확인하고 직접 편집·고정·제외할 수 있습니다</p></div>
                    <div class="lb-actions">${v?.storyClock ? pill(`시계 · ${v.storyClock}`, 'gold') : ''}${mv.filter === 'missing' ? pill('미기억 턴만 보는 중', 'warn') : ''}</div>
                </div>
                <div class="lb-mv-box">
                    <div class="lb-mv-bar">
                        <input class="lb-input" type="text" data-mem-search="1" value="${escapeHtml(mv.search)}" placeholder="기억 검색 (내용 · 장소 · 인물 · 4축)">
                        <div class="lb-seg">
                            <button type="button" class="lb-seg-btn${mv.filter === 'turns' ? ' is-on' : ''}" data-action="mem-filter" data-val="turns">턴 (${totalTurns})</button>
                            <button type="button" class="lb-seg-btn${mv.filter === 'episodes' ? ' is-on' : ''}" data-action="mem-filter" data-val="episodes">에피소드 (${totalEps})</button>
                            <button type="button" class="lb-seg-btn${mv.filter === 'missing' ? ' is-on' : ''}" data-action="mem-filter" data-val="missing">미기억 (${missingCnt})</button>
                        </div>
                        ${btn(mv.favOnly ? '★ 고정만' : '☆ 고정만', 'mem-fav-only', {}, mv.favOnly ? 'primary sm' : 'sm')}
                    </div>
                    <div class="lb-mv-scroll" data-mem-scroll="1"><div class="lb-mv-list" data-mem-list="1">${renderMemoryViewerList(info)}</div></div>
                    <div class="lb-mv-foot">
                        <span data-mem-count="1">${escapeHtml(formatViewerCount(info))}</span>
                        <div class="lb-actions">${btn('↑ 맨 위로', 'mem-scroll-top', {}, 'ghost sm')}${btn('↓ 맨 아래로', 'mem-scroll-bottom', {}, 'ghost sm')}</div>
                    </div>
                </div>`;
        };

        const renderMemory = () => {
            const ms = state.memStatus;
            if (!ms || !state.viewer) void loadMemStatus();
            const backoff = ms?.chatKey ? MemorySync.getBackoffState(ms.chatKey) : null;
            const last = MemoryState.lastSync;
            const pct = ms?.ok && ms.totalTurns ? Math.round((Math.min(ms.summarizedTurns, ms.totalTurns) / ms.totalTurns) * 100) : 0;
            return `
                <div class="lb-sec"><div><h2>현재 채팅</h2><p>${ms?.hasChat ? escapeHtml(ms.label || '이름 없음') : '열린 채팅이 없습니다'}</p></div>
                    <div class="lb-actions">${btn('새로고침', 'mem-refresh', {}, 'ghost sm')}${btn('지금 동기화', 'mem-sync')}</div></div>
                <div class="lb-grid">
                    <div class="lb-card"><span class="lb-kicker">기억된 턴</span><div class="lb-stat">${ms?.ok ? ms.totalTurns : '—'}</div><div class="lb-sub">요약 대기 ${ms?.ok ? ms.missingL0 : '—'}건</div></div>
                    <div class="lb-card"><span class="lb-kicker">요약 진행률</span><div class="lb-stat">${ms?.ok ? pct : '—'}<small>%</small></div><div class="lb-meter" style="margin-top:8px"><i style="width:${pct}%"></i></div></div>
                    <div class="lb-card"><span class="lb-kicker">에피소드</span><div class="lb-stat">${ms?.ok ? ms.episodes : '—'}</div><div class="lb-sub">${CORE_CONFIG.memory.episodeIntervalTurns}턴마다 하나로 묶음</div></div>
                    <div class="lb-card"><span class="lb-kicker">벡터</span><div class="lb-stat">${ms?.ok ? ms.vectors : '—'}</div><div class="lb-sub">${isEmbeddingConfigured(CORE_CONFIG) ? '의미 검색 사용' : '임베딩 미연결'}</div></div>
                </div>
                ${ms && !ms.ok && ms.error ? `<div class="lb-result bad">${escapeHtml(ms.error)}</div>` : ''}
                ${backoff?.pausedUntil > Date.now() ? `<div class="lb-banner info" style="margin-top:14px"><span>요약이 연속으로 실패해 ${fmtTime(backoff.pausedUntil)}까지 잠시 멈췄습니다 · ${escapeHtml(backoff.lastError)}</span>${btn('지금 다시 시도', 'mem-sync', {}, 'sm')}</div>` : ''}
                ${last ? `<div class="lb-sub" style="margin-top:10px">마지막 동기화 ${fmtAgo(last.at)} · 요약 ${last.summarizedL0 || 0} · 에피소드 ${last.consolidatedEps || 0} · 벡터 ${last.embeddedCount || 0} · 확장 전달 ${last.dispatched || 0}</div>` : ''}

                ${renderMemoryViewer()}`;
        };

        const renderMemorySettings = () => {
            if (state.araya === null) { state.araya = false; void loadAraya(); }
            if (state.regexState === null) { state.regexState = false; void loadRegexState(false); }
            const ar = state.araya || null;
            const rx = state.regexState || null;
            const srRowObj = (p = {}) => ({ custom: false, value: '', open: '', close: '', action: 'ignoredTags', control: null, ...p });
            if (!state.srDraft) {
                const effRules = resolveEffectiveSourceRules({
                    sourceRules: CORE_CONFIG.memory.sourceRules,
                    sourceIgnoreTags: normalizeSourceIgnoreTags(state.form?.memory?.sourceIgnoreTags ?? CORE_CONFIG.memory.sourceIgnoreTags)
                });
                const rows = [];
                for (const act of ['ignoredTags', 'unwrapTags', 'sourceTags']) {
                    for (const e of effRules[act]) {
                        rows.push(typeof e === 'object' ? srRowObj({ custom: true, open: e.open, close: e.close, action: act }) : srRowObj({ value: e, action: act }));
                    }
                }
                for (const ctrl of effRules.controls) {
                    const cf = SOURCE_CONTROL_FORMS[ctrl];
                    if (cf) rows.push(srRowObj({ custom: true, open: cf.open, close: cf.close, control: ctrl }));
                }
                rows.push(srRowObj());
                state.srDraft = { rows };
            }
            const actOpts = [['ignoredTags', '내용 전체 제외'], ['unwrapTags', '태그만 제거'], ['sourceTags', '이 안만 분석']];
            const srRowsHtml = state.srDraft.rows.map((r, i) => `
                <div class="lb-inline" style="gap:6px;margin-bottom:6px;flex-wrap:wrap">
                    ${r.custom
                        ? `<input class="lb-input" style="flex:1;min-width:110px" data-sr-open="${i}" placeholder="시작 표식" value="${escapeHtml(r.open)}">
                           <input class="lb-input" style="flex:1;min-width:110px" data-sr-close="${i}" placeholder="끝 표식 (비우면 단일)" value="${escapeHtml(r.close)}">`
                        : `<input class="lb-input" style="flex:1;min-width:150px" data-sr-val="${i}" placeholder="태그 이름 또는 <tag>예시</tag>" value="${escapeHtml(r.value)}">`}
                    <select class="lb-select" style="width:auto" data-sr-act="${i}">${actOpts.map(([v, l]) => `<option value="${v}"${r.action === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
                    <label class="lb-sub" style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap"><input type="checkbox" data-sr-custom="${i}"${r.custom ? ' checked' : ''}> 시작·끝 표식</label>
                    ${r.control ? pill(SOURCE_CONTROL_FORMS[r.control]?.label || r.control) : ''}
                    ${btn('삭제', 'sr-del', { idx: String(i) }, 'danger ghost sm')}
                </div>`).join('');
            const pv = state.srPreview;
            const scn = state.srScan;
            const pvHtml = pv ? `<div class="lb-card" style="margin-top:8px;padding:10px">
                <div class="lb-actions" style="margin-bottom:4px">${pill(pv.label || '미리보기')}${pv.warnings?.length ? `<span class="lb-sub" style="color:var(--lb-bad)">${escapeHtml(pv.warnings.join(' '))}</span>` : ''}</div>
                <pre style="white-space:pre-wrap;margin:0;font-size:12px;max-height:180px;overflow:auto">${escapeHtml(pv.text || '(분석할 내용 없음)')}</pre>
            </div>` : '';
            const scHtml = Array.isArray(scn) ? `<div class="lb-card" style="margin-top:8px;padding:10px">${scn.length ? scn.map(it => `
                <div class="lb-inline" style="gap:6px;margin-bottom:4px;flex-wrap:wrap">
                    ${pill(it.name)}${it.hint ? pill(it.hint) : ''}<span class="lb-sub">${it.messages}개 · ${it.count}회</span>
                    ${it.action ? pill(actOpts.find(x => x[0] === it.action)?.[1] || it.action, 'ok') : btn('+ 제외', 'sr-quick', { name: it.name }, 'sm')}
                    <code class="lb-sub">${escapeHtml(it.example)}</code>
                </div>`).join('') : '<div class="lb-sub">찾은 태그나 표식이 없습니다.</div>'}</div>` : '';
            const rxOff = new Set(rx?.off || []);
            const renderRxGroup = (title, src, list = []) => !list.length ? '' : `<details style="margin-top:6px"><summary class="lb-sub" style="cursor:pointer">${escapeHtml(title)} · 켜짐 ${list.filter(e => !rxOff.has(LibraDbMemoryEngine.regexKey(src, e))).length}/${list.length}</summary>
                <div class="lb-form" style="margin-top:6px">${list.map(e => {
                    const k = LibraDbMemoryEngine.regexKey(src, e);
                    return `<label class="lb-switch"><span><b>${escapeHtml(e.comment || '(이름 없음)')}</b><small><code>${escapeHtml(String(e.in || '').slice(0, 60))}</code></small></span><input type="checkbox" data-rx="${escapeHtml(k)}"${!rxOff.has(k) ? ' checked' : ''}><span class="lb-track"></span></label>`;
                }).join('')}</div></details>`;
            const clockTxt = state.memStatus?.storyClock?.display
                ? `${state.memStatus.storyClock.display}${state.memStatus.storyClock.weekday ? ` (${state.memStatus.storyClock.weekday})` : ''}`
                : '';

            return `
                <div class="lb-sec">
                    <div><h2>기억 설정</h2><p>분석 방식, 회상 분량, 원문 규칙, 컨텍스트 커터를 조절합니다</p></div>
                    <div class="lb-actions">${btn('← 기억 뷰어로', 'mem-settings-close', {}, 'ghost sm')}</div>
                </div>
                <div class="lb-grid two">
                    <div class="lb-card">
                        ${fieldSwitch('memory.enabled', '장기기억 사용', '끄면 기억 회상과 자동 요약을 모두 멈춥니다')}
                        ${fieldSwitch('memory.autoSummarize', '자동 요약', '응답이 끝날 때마다 새 턴을 AI로 요약합니다')}
                        ${fieldSwitch('memory.autoEmbed', '자동 벡터화', '요약된 턴을 임베딩해 의미 검색에 씁니다')}
                        ${fieldSwitch('memory.splitMemoryInjection', '정적·동적 2단 분리 주입', '장기 요약은 위쪽에 고정해 프롬프트 캐시를 살립니다')}
                    </div>
                    <div class="lb-card lb-form">
                        <div class="lb-row">
                            ${fieldSelect('memory.packetMode', '분석 방식 (패킷 모드)', [
                                { value: 'llm', label: '별도 요청 (llm)' },
                                { value: 'inline', label: '답변과 함께 (inline)' }
                            ], { help: 'llm은 보조/주 모델로 별도 분석, inline은 본 응답 끝에 <!-- LIBRA_PKT -->를 함께 출력합니다' })}
                            ${fieldSelect('memory.packetLang', '기억 요약 언어', [
                                { value: 'source', label: '원문 언어 유지' },
                                { value: 'ko', label: '한국어' },
                                { value: 'en', label: 'English' },
                                { value: 'ja', label: '日本語' },
                                { value: 'zh', label: '中文' }
                            ])}
                        </div>
                        <div class="lb-row">
                            ${fieldText('memory.recallBudgetChars', '회상 분량 (글자)', { type: 'number', min: 800, max: 40000, step: 100 })}
                            ${fieldText('memory.excludeRecentTurns', '최근 제외 턴', { type: 'number', min: 0, max: 40, help: '프롬프트에 이미 있는 최근 턴은 회상하지 않습니다' })}
                        </div>
                    </div>
                </div>

                <div class="lb-sec"><div><h2>기억 세부 · 에피소드</h2><p>턴·에피소드 묶음과 회상 항목 수를 조절합니다</p></div></div>
                <div class="lb-grid two">
                    <div class="lb-card lb-form">
                        <div class="lb-row">
                            ${fieldText('memory.maxItemsPerAxis', '축별 최대 항목', { type: 'number', min: 1, max: 12 })}
                            ${fieldText('memory.contextTurns', '검색 문맥 턴 수', { type: 'number', min: 1, max: 12 })}
                            ${fieldText('memory.maxExcerptChars', '원문 발췌 최대 글자', { type: 'number', min: 240, max: 3000, step: 60 })}
                        </div>
                        <div class="lb-row">
                            ${fieldText('memory.maxTurnsPerSync', '동기화당 요약 수', { type: 'number', min: 1, max: 20 })}
                            ${fieldText('memory.episodeIntervalTurns', '에피소드 묶음 단위', { type: 'number', min: 2, max: 120 })}
                            ${fieldText('memory.episodeExcludeRecent', '에피소드 제외 최근 턴', { type: 'number', min: 0, max: 40 })}
                        </div>
                    </div>
                    <div class="lb-card lb-form">
                        ${fieldSwitch('memory.resumEnabled', '에피소드로 묶기', '여러 턴이 쌓이면 한 에피소드 줄거리로 요약합니다')}
                        <div class="lb-row">
                            ${fieldText('memory.resumMaxRecall', '주입할 에피소드 수', { type: 'number', min: 1, max: 6 })}
                            ${fieldSelect('memory.resumInputMode', '에피소드 입력 소스', [
                                { value: 'packet', label: '턴 분석 결과 (packet)' },
                                { value: 'raw', label: '대화 원문 (raw)' }
                            ])}
                        </div>
                    </div>
                </div>

                <div class="lb-sec">
                    <div><h2>긴 채팅 줄이기 · 캐시 최적화 (컨텍스트 커터)</h2><p>토큰이 길어질 때 기억이 완료된 오래된 턴만 요청에서 안전하게 덜어내어 비용과 프롬프트 캐시 효율을 유지합니다</p></div>
                    <div class="lb-actions">${pill(`제외 중 ${Number(state.memStatus?.cutter?.omittedCount || 0)}턴`, state.memStatus?.cutter?.omittedCount ? 'ok' : '')}${btn('컷 위치 초기화', 'mem-reset-cut', {}, 'ghost sm')}</div>
                </div>
                <div class="lb-grid two">
                    <div class="lb-card">
                        ${fieldSwitch('memory.contextCutterEnabled', '긴 채팅 자동 줄이기', '임계 토큰을 넘으면 오래된 메시지를 요청에서 자동으로 뺍니다')}
                        ${fieldSwitch('memory.contextCutterOnlyMemorized', '기억한 턴만 줄이기', 'L0 요약이나 에피소드가 확정된 턴만 안전하게 컷합니다')}
                    </div>
                    <div class="lb-card lb-form">
                        <div class="lb-row">
                            ${fieldText('memory.contextCutterMaxTokens', '줄이기 시작할 토큰', { type: 'number', min: 4000, max: 200000, step: 1000 })}
                            ${fieldText('memory.contextCutterTrimPercent', '한 번에 줄일 비율 (%)', { type: 'number', min: 5, max: 80, step: 5 })}
                        </div>
                        <div class="lb-row">
                            ${fieldText('memory.contextCutterPreserveMessages', '항상 남길 최근 메시지', { type: 'number', min: 2, max: 50, step: 1 })}
                            ${fieldText('memory.contextCutterCacheTtlSec', '캐시 유지 시간 (초)', { type: 'number', min: 0, max: 3600, step: 30, help: '이 시간 안에는 컷 위치를 고정해 프롬프트 캐시를 지킵니다' })}
                        </div>
                    </div>
                </div>

                <div class="lb-sec">
                    <div><h2>후보정 · 이야기 시계 · OOC</h2><p>만료 훅·푸터 충돌 보정, 작중 역법, OOC 자동 침묵을 관리합니다</p></div>
                    ${clockTxt ? `<div class="lb-actions">${pill(`현재 시각 · ${clockTxt}`, 'ok')}</div>` : ''}
                </div>
                <div class="lb-grid two">
                    <div class="lb-card">
                        ${fieldSwitch('memory.postPruneStaleHooks', '만료 대기 훅 정리', '장면이 지난 1턴짜리 대기(P) 훅을 자동 정리합니다')}
                        ${fieldSwitch('memory.postIsolateSceneEntities', '장면 인물 격리 · 호칭 통합', '오프씬 기억 혼입을 막고 등장인물을 분리합니다')}
                        ${fieldSwitch('memory.postReconcileFooter', '푸터 · 패킷 위치 충돌 보정', 'Leave <statusdata>와 인라인 패킷 위치 충돌을 자동 보정합니다')}
                        ${fieldSwitch('memory.cleanContextPackets', '요청에서 분석 표식 정리', '직전 응답의 패킷 주석·이전 주입 기억을 요청에서 정리합니다')}
                        ${fieldSwitch('memory.cleanLegacyHayakuPackets', 'HAYAKU 구 패킷 정리', '컨텍스트에 남은 구 HAYAKU 패킷을 함께 정리합니다')}
                    </div>
                    <div class="lb-card lb-form">
                        ${fieldSwitch('memory.oocAutoSilence', 'OOC 자동 침묵 · @기억 질의', 'OOC 대화에서는 기억 주입·저장을 멈추고, @기억 질문만 읽기 전용 모드로 답합니다')}
                        ${fieldSwitch('memory.oocMode', 'OOC 모드 켜기 (수동)', '켜 두면 모든 일반 입력을 OOC로 간주해 자동 침묵합니다')}
                        ${fieldText('memory.storyAnchorDate', '이야기 기준일 (YYYY-MM-DD)', { placeholder: '예: 2026-03-15' })}
                        ${fieldText('memory.storyCalendar', '작중 역법 (비우면 그레고리력)', { placeholder: '예: 황제력|월:30x12|요일:빛,불,물 또는 음력/기원전' })}
                    </div>
                </div>

                <div class="lb-sec"><div><h2>원문 태그 필터 · OOC · RisuAI 정규식</h2><p>규칙 순서는 ‘이 안만 분석 → 내용 전체 제외 → 태그만 제거’이며, 변경해도 기존 기억을 유지합니다</p></div></div>
                <div class="lb-grid two">
                    <div class="lb-card lb-form">
                        <h3>원문 분석 규칙</h3>
                        <p class="lb-sub">${escapeHtml(state.srStatus || '태그 이름, <tag>예시</tag>, 또는 시작·끝 표식 규칙을 지정하세요.')}</p>
                        ${srRowsHtml}
                        <div class="lb-actions">
                            ${btn('규칙 적용', 'sr-apply', {}, 'primary sm')}
                            ${btn('+ 규칙 추가', 'sr-add', {}, 'sm')}
                            ${btn('현재 채팅 미리보기', 'sr-preview', {}, 'ghost sm')}
                            ${btn('채팅에서 태그 찾기', 'sr-scan', {}, 'ghost sm')}
                            ${btn('기본값 복원', 'sr-reset', {}, 'danger ghost sm')}
                        </div>
                        ${pvHtml}${scHtml}
                        <details style="margin-top:8px"><summary class="lb-sub" style="cursor:pointer">단순 제외 태그 목록 (textarea)</summary>
                            <div class="lb-field" style="margin-top:6px">
                                <textarea class="lb-textarea" data-bind="memory.sourceIgnoreTags" placeholder="lb-xnai&#10;statusdata">${escapeHtml(getPath(state.form, 'memory.sourceIgnoreTags') ?? '')}</textarea>
                            </div>
                        </details>
                    </div>
                    <div class="lb-card lb-form">
                        <h3>RisuAI 정규식 · 이 채팅에 적용</h3>
                        ${fieldSwitch('memory.useCharRegex', '캐릭터 정규식 사용', '캐릭터 카드의 editprocess 정규식을 원문 정제에 적용합니다')}
                        ${fieldSwitch('memory.useModuleRegex', '모듈 정규식 사용', '활성 RisuAI 모듈의 editprocess 정규식을 적용합니다')}
                        <div class="lb-actions">
                            ${btn('모듈 새로고침', 'rx-refresh', {}, 'sm ghost')}
                            ${btn('정규식 JSON 올리기', 'rx-upload', {}, 'sm')}
                            ${rx?.chatUpload ? btn('올린 정규식 지우기', 'rx-clear', {}, 'danger ghost sm') : ''}
                            <input type="file" accept="application/json,.json" data-file="rx-upload" style="display:none">
                        </div>
                        ${rx && rx.charList ? renderRxGroup(rx.chatUpload ? '올린 정규식' : '캐릭터 editprocess', rx.charSrc, rx.charList) : ''}
                        ${rx && rx.modList ? renderRxGroup('모듈 editprocess', 'module', rx.modList) : ''}
                        ${rx && !rx.charList?.length && !rx.modList?.length ? '<div class="lb-sub" style="margin-top:6px">적용된 editprocess 정규식이 없습니다.</div>' : ''}
                    </div>
                </div>

                <div class="lb-sec"><div><h2>백업 · 다시 만들기 · 이전</h2><p>백업·복원, 재분석, 임베딩 정리를 실행합니다</p></div></div>
                <div class="lb-grid two">
                    <div class="lb-card">
                        <h3>채팅 기억 · 확장 백업</h3>
                        <p class="lb-sub">턴 요약, 에피소드, 벡터와 연결된 확장의 채팅별 데이터를 한 JSON 파일에 함께 저장합니다. 이어받기는 앞부분 기억으로 붙이고, 복원은 백업 기록으로 되돌립니다.</p>
                        <div class="lb-actions">${btn('내보내기', 'mem-export')}${btn('이어받기', 'mem-import')}${btn('복원', 'mem-restore', {}, 'danger ghost')}${state.viewer?.dormantCount ? btn(`갈라진 기록 정리 (${state.viewer.dormantCount})`, 'mem-prune-dormant', {}, 'danger ghost') : ''}<input type="file" accept="application/json,.json" data-file="mem-import" style="display:none"></div>
                        ${resultBox('backup')}
                    </div>
                    <div class="lb-card">
                        <h3>다시 만들기 · 임베딩 관리</h3>
                        <p class="lb-sub">원문 규칙 변경이나 AI 교체 후 기존 기억을 다시 생성하거나 저장된 벡터 캐시를 비웁니다.</p>
                        <div class="lb-actions">${btn('최근 5턴 다시 분석', 'mem-reanalyze-recent')}${btn('전체 다시 분석', 'mem-reanalyze-all', {}, 'danger ghost')}${btn('에피소드 지금 묶기', 'mem-resum-now')}${btn('저장된 벡터 비우기', 'mem-clear-emb', {}, 'danger ghost')}</div>
                        ${resultBox('maint')}
                    </div>
                    <div class="lb-card">
                        <h3>전역 설정 · 확장 프로필 백업</h3>
                        <p class="lb-sub">본체 설정과 모든 확장의 설정·전역 프로필을 JSON으로 저장하거나 복원합니다. API 키는 자동으로 제외되며, 기존 API 키는 복원 시 유지됩니다.</p>
                        <div class="lb-actions">${btn('설정 내보내기', 'cfg-export')}${btn('설정 복원', 'cfg-import', {}, 'danger ghost')}<input type="file" accept="application/json,.json" data-file="cfg-import" style="display:none"></div>
                        ${resultBox('globalBackup')}
                    </div>
                    <div class="lb-card">
                        <h3>ARAYA 기억 인계</h3>
                        ${ar && ar.detected ? `<p class="lb-sub">ARAYA 채팅 ${ar.totalCount}개 중 ${ar.inheritedCount}개 인계됨 · 대기 ${ar.pendingCount}개</p>
                            <div class="lb-actions">${btn('남은 채팅 모두 인계', 'araya-takeover', {}, ar.pendingCount ? '' : 'ghost')}</div>`
                            : `<p class="lb-sub">${ar === false ? '확인 중…' : '감지된 ARAYA 기억이 없습니다. 원본은 지우지 않고 읽기만 합니다.'}</p>`}
                        ${resultBox('araya')}
                    </div>
                </div>
                ${savebar('memory')}`;
        };

        const capabilityChips = (caps = []) => caps.map(c => `<span class="lb-chip">${escapeHtml(ExtensionKernel.CAPABILITY_LABELS[c] || c)}</span>`).join('');
        const extSettingsForm = (ext) => {
            const schema = ext.settingsSchema || [];
            if (!state.extForms[ext.id]) state.extForms[ext.id] = clone(ext.settings || {});
            const values = state.extForms[ext.id];
            if (!schema.length) return '<div class="lb-help">이 확장은 별도 설정이 없습니다.</div>';
            const sections = new Map();
            schema.forEach((f) => {
                const sec = f.section || '';
                if (!sections.has(sec)) sections.set(sec, []);
                sections.get(sec).push(f);
            });
            const renderField = (f) => {
                const v = values[f.key];
                const bind = `data-ext-bind="${escapeHtml(ext.id)}" data-key="${escapeHtml(f.key)}"`;
                const help = f.description ? `<div class="lb-help">${escapeHtml(f.description)}</div>` : '';
                if (f.type === 'boolean') {
                    return `<label class="lb-switch"><span><b>${escapeHtml(f.label)}</b>${f.description ? `<small>${escapeHtml(f.description)}</small>` : ''}</span><input type="checkbox" ${bind}${v === true ? ' checked' : ''}><span class="lb-track"></span></label>`;
                }
                if (f.type === 'select') {
                    return `<div class="lb-field"><label>${escapeHtml(f.label)}</label><select class="lb-select" ${bind}>${f.options.map(o => `<option value="${escapeHtml(o.value)}"${String(v) === o.value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>${help}</div>`;
                }
                if (f.type === 'textarea') {
                    return `<div class="lb-field"><label>${escapeHtml(f.label)}</label><textarea class="lb-textarea" ${bind}>${escapeHtml(v ?? '')}</textarea>${help}</div>`;
                }
                const num = f.type === 'number';
                return `<div class="lb-field"><label>${escapeHtml(f.label)}</label><input class="lb-input" type="${num ? 'number' : 'text'}" ${bind} value="${escapeHtml(v ?? '')}"${num && f.min !== null ? ` min="${f.min}"` : ''}${num && f.max !== null ? ` max="${f.max}"` : ''}${num && f.step !== null ? ` step="${f.step}"` : ''}>${help}</div>`;
            };
            return `<div class="lb-form">${[...sections.entries()].map(([sec, fields]) => `${sec ? `<div class="lb-kicker" style="margin-top:6px">${escapeHtml(sec)}</div>` : ''}${fields.map(renderField).join('')}`).join('')}
                <div class="lb-actions">${btn('설정 저장', 'ext-save', { ext: ext.id }, 'primary sm')}${btn('기본값', 'ext-reset', { ext: ext.id }, 'ghost sm')}</div></div>`;
        };
        const renderExtensions = () => {
            const exts = ExtensionKernel.list();
            const cat = state.catalog;
            if (!cat && !state.catalogLoading) void loadCatalog(false);
            const catalogByName = new Map((cat?.items || []).map(i => [i.pluginName, i]));
            const connectedNames = new Set(exts.map(e => e.pluginName).filter(Boolean));
            const installedCards = exts.map((ext) => {
                const entry = catalogByName.get(ext.pluginName);
                const icon = entry?.icon || '🧩';
                const open = state.expanded === ext.id;
                const ledger = ext.ledger || [];
                return `
                    <div class="lb-card lb-ext">
                        <div class="lb-ext-icon">${escapeHtml(icon)}</div>
                        <div>
                            <h3>${escapeHtml(ext.name)} <span class="lb-dim lb-mono">v${escapeHtml(ext.version)}</span>${entry?.tier === 'core' ? pill('3대 확장 코어', 'gold') : ''}${ext.transport === 'link' ? pill('독립 플러그인', 'blue') : pill('내장')}${ext.enabled ? '' : pill('꺼짐', 'warn')}${entry?.updateAvailable ? pill(`업데이트 v${entry.version}`, 'gold') : ''}</h3>
                            <p>${escapeHtml(ext.description || entry?.description || '')}</p>
                            <div>${capabilityChips(ext.capabilities)}</div>
                            ${ext.status?.lastError ? `<div class="lb-result bad">최근 오류 · ${escapeHtml(ext.status.lastError)}</div>` : ''}
                        </div>
                        <div class="lb-actions" style="justify-content:flex-end">
                            <label class="lb-switch" style="padding:0"><input type="checkbox" data-action-change="ext-toggle" data-ext="${escapeHtml(ext.id)}"${ext.enabled ? ' checked' : ''}><span class="lb-track"></span></label>
                            ${ext.hasApp ? btn('열기', 'ext-open', { ext: ext.id }, 'sm') : ''}
                            ${btn(open ? '접기' : '설정', 'ext-expand', { ext: ext.id }, 'sm ghost')}
                        </div>
                        ${open ? `<div class="lb-ext-body">
                            ${extSettingsForm(ext)}
                            ${ledger.length ? `<div class="lb-kicker" style="margin:16px 0 6px">최근 호출</div><div class="lb-log">${ledger.slice().reverse().map(l => `<div class="lb-log-item"><time>${fmtTime(l.at)}</time><span class="lb-dim">${l.error ? '!' : '✓'}</span><span>${escapeHtml(l.hook)} · ${Number(l.durationMs || 0)}ms${l.injectedChars ? ` · ${l.injectedChars}자` : ''}${l.error ? ` · ${escapeHtml(l.error)}` : ''}</span></div>`).join('')}</div>` : ''}
                            <div class="lb-actions" style="margin-top:14px">${entry?.updateAvailable ? btn('업데이트', 'ext-install', { plugin: ext.pluginName }, 'sm') : ''}${ext.transport === 'link' ? btn('제거', 'ext-uninstall', { plugin: ext.pluginName }, 'sm danger ghost') : ''}</div>
                        </div>` : ''}
                    </div>`;
            }).join('');
            const sourceLabel = { github: ['GitHub 최신', 'ok'], cache: ['캐시된 목록', 'warn'], builtin: ['내장 목록', 'warn'], error: ['불러오기 실패', 'bad'] };
            const src = sourceLabel[cat?.source] || ['…', ''];
            const catalogCards = (cat?.items || []).filter(i => !connectedNames.has(i.pluginName)).map((item) => {
                const statusPill = item.status === 'migrating' ? pill('이식 중', 'warn') : (item.status === 'beta' ? pill('베타', 'blue') : '');
                let action;
                if (item.installed) action = `${pill('설치됨 · 연결 대기', 'blue')}${item.updateAvailable ? btn('업데이트', 'ext-install', { plugin: item.pluginName }, 'sm') : ''}`;
                else if (!item.installable) action = btn('준비 중', 'noop', { disabled: true }, 'sm');
                else action = `${btn('설치', 'ext-install', { plugin: item.pluginName }, 'sm primary')}${btn('파일 받기', 'ext-download', { plugin: item.pluginName }, 'sm ghost')}`;
                return `
                    <div class="lb-card lb-ext">
                        <div class="lb-ext-icon">${escapeHtml(item.icon)}</div>
                        <div><h3>${escapeHtml(item.name)} <span class="lb-dim lb-mono">v${escapeHtml(item.version)}</span>${statusPill}${item.tier === 'core' ? pill('3대 확장 코어', 'gold') : ''}${item.recommended ? pill(item.tier === 'core' ? '권장 설치' : '추천', item.tier === 'core' ? 'ok' : 'gold') : ''}${item.customRegistry ? pill('외부', 'blue') : ''}</h3>
                            <p>${escapeHtml(item.description)}</p><div>${capabilityChips(item.capabilities)}</div>
                            ${item.ipcReady ? '' : '<div class="lb-help">본체의 IPC 허용 목록에 없는 플러그인입니다. 설치 시 자동 허용되거나 아래에서 직접 허용할 수 있습니다.</div>'}
                            ${resultBox(`install:${item.pluginName}`)}</div>
                        <div class="lb-actions" style="justify-content:flex-end">${action}</div>
                    </div>`;
            }).join('');
            const extCand = state.extCandidates || { candidates: [], allowed: CORE_CONFIG.extensions.customIpcAllow || [] };
            const customRegs = Installer.getCustomRegistries();
            const customAllowList = normalizeCustomIpcAllow(CORE_CONFIG.extensions.customIpcAllow || []);
            const thirdPartyPanel = `
                <div class="lb-sec"><div><h2>외부 확장 연결 (서드파티 IPC 허용)</h2><p>공식 카탈로그에 없는 개인/커뮤니티 확장을 RisuAI에 설치했다면 여기서 IPC 통신을 1클릭으로 허용할 수 있습니다</p></div>
                    <div class="lb-actions">${btn('본체 헤더 재적용', 'ext-ipc-sync', {}, 'ghost sm')}</div></div>
                <div class="lb-card lb-form">
                    <div class="lb-inline">
                        <input class="lb-input" type="text" data-temp-bind="extIpcInput" value="${escapeHtml(state.extIpcInput || '')}" placeholder="외부 플러그인 //@name 입력 (예: my_custom_libra_ext)" autocomplete="off" spellcheck="false">
                        ${btn('연결 허용', 'ext-ipc-add', {}, 'primary sm')}
                    </div>
                    <div class="lb-help">허용 시 LIBRA 본체의 <code>//@allowed-ipc</code> 헤더를 자동 갱신하고 플러그인을 다시 불러옵니다. (본체 업데이트 후에는 <b>본체 헤더 재적용</b>을 눌러 복원)</div>
                    ${extCand.candidates.length ? `<div class="lb-kicker" style="margin-top:8px">RisuAI에서 감지된 외부 LIBRA 확장 (${extCand.candidates.length}건)</div>
                        <div style="display:flex;flex-direction:column;gap:8px">${extCand.candidates.map(c => `
                            <div class="lb-row" style="align-items:center;justify-content:space-between;padding:8px 10px;border:1px solid var(--lb-line);border-radius:10px">
                                <div><b>${escapeHtml(c.displayName)}</b> <span class="lb-dim lb-mono">${escapeHtml(c.pluginName)}${c.version ? ` v${escapeHtml(c.version)}` : ''}</span> ${c.connected ? pill('연결됨', 'ok') : (c.allowed ? pill('허용됨 · 대기', 'blue') : pill('차단됨', 'warn'))}</div>
                                <div class="lb-actions">${c.allowed ? btn('해제', 'ext-ipc-revoke', { plugin: c.pluginName }, 'sm danger ghost') : btn('연결 허용', 'ext-ipc-allow', { plugin: c.pluginName }, 'sm primary')}</div>
                            </div>`).join('')}</div>` : ''}
                    ${customAllowList.length ? `<div class="lb-kicker" style="margin-top:8px">현재 허용된 외부 플러그인 (${customAllowList.length}건)</div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px">${customAllowList.map(n => `<span class="lb-chip"><span class="lb-mono">${escapeHtml(n)}</span> ${btn('✕', 'ext-ipc-revoke', { plugin: n }, 'xs ghost')}</span>`).join('')}</div>` : ''}
                    ${resultBox('ext-ipc')}
                </div>
                <div class="lb-sec"><div><h2>커스텀 레지스트리 (외부 카탈로그 URL)</h2><p>외부 제작자가 배포한 <code>registry.json</code> 주소를 등록하면 위 카탈로그에서 바로 설치·업데이트할 수 있습니다</p></div></div>
                <div class="lb-card lb-form">
                    <div class="lb-inline">
                        <input class="lb-input" type="url" data-temp-bind="extRegInput" value="${escapeHtml(state.extRegInput || '')}" placeholder="https://raw.githubusercontent.com/.../registry.json" autocomplete="off" spellcheck="false">
                        ${btn('레지스트리 추가', 'ext-reg-add', {}, 'primary sm')}
                    </div>
                    ${customRegs.length ? `<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">${customRegs.map(u => `
                        <div class="lb-row" style="align-items:center;justify-content:space-between;padding:6px 10px;border:1px solid var(--lb-line);border-radius:9px">
                            <span class="lb-mono lb-dim" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(u)}</span>
                            ${btn('삭제', 'ext-reg-remove', { url: u }, 'sm danger ghost')}
                        </div>`).join('')}</div>` : ''}
                    ${(cat?.customErrors || []).length ? `<div class="lb-result bad">${escapeHtml(cat.customErrors.map(e => `${e.url}: ${e.error}`).join(' / '))}</div>` : ''}
                    ${resultBox('ext-reg')}
                </div>`;
            return `
                <div class="lb-sec"><div><h2>연결된 확장</h2><p>설치된 확장 플러그인은 RisuAI가 불러올 때 LIBRA에 자동으로 연결됩니다</p></div>
                    <div class="lb-actions">${btn('점검', 'self-check', {}, 'ghost sm')}</div></div>
                ${installedCards ? `<div class="lb-grid two" style="grid-template-columns:1fr">${installedCards}</div>` : '<div class="lb-empty">연결된 확장이 없습니다. 아래 카탈로그에서 설치해 보세요.</div>'}
                ${resultBox('self-check')}
                <div class="lb-sec"><div><h2>GitHub 카탈로그</h2><p>${escapeHtml(LIBRA_REPO.owner)}/${escapeHtml(LIBRA_REPO.name)} · ${pill(src[0], src[1])} ${cat?.coreUpdate ? pill(`본체 업데이트 v${cat.coreUpdate}`, 'gold') : ''}</p></div>
                    <div class="lb-actions">${btn('새로고침', 'catalog-refresh', {}, 'ghost sm')}</div></div>
                ${state.catalogLoading && !cat ? '<div class="lb-empty"><span class="lb-spin"></span> 카탈로그를 불러오는 중…</div>' : ''}
                ${cat?.error && cat.source !== 'github' ? `<div class="lb-help" style="margin-bottom:10px">GitHub에 연결하지 못해 ${cat.source === 'cache' ? '마지막으로 받은' : '본체에 내장된'} 목록을 표시합니다 · ${escapeHtml(cat.error)}</div>` : ''}
                ${catalogCards ? `<div class="lb-grid two" style="grid-template-columns:1fr">${catalogCards}</div>` : (cat ? '<div class="lb-empty">모든 확장이 설치되어 있습니다.</div>' : '')}
                ${state.install?.manual ? renderManualInstall(state.install) : ''}
                ${thirdPartyPanel}
                <div class="lb-sec"><div><h2>확장 계층 설정</h2><p>확장이 프롬프트에 넣을 수 있는 분량과 응답 대기 시간</p></div></div>
                <div class="lb-card lb-form"><div class="lb-row">
                    ${fieldText('extensions.promptBudgetTokens', '확장 프롬프트 예산 (토큰)', { type: 'number', min: 0, max: 40000, step: 100 })}
                    ${fieldText('extensions.hookTimeoutMs', '확장 응답 대기 (ms)', { type: 'number', min: 200, max: 15000, step: 100, help: '시간 안에 답하지 않은 확장은 이번 응답에서 건너뜁니다' })}
                </div></div>
                ${savebar('extensions')}`;
        };
        const renderManualInstall = (report) => `
            <div class="lb-banner info" style="margin-top:14px;display:block">
                <b>RisuAI가 데이터베이스 쓰기를 허용하지 않아 자동 설치를 마치지 못했습니다.</b>
                <div class="lb-sub" style="margin:6px 0 10px">파일을 받은 뒤 RisuAI → 설정 → 플러그인 → 가져오기로 추가하세요.</div>
                <div class="lb-actions">${(report.downloads || []).map(d => btn(`${escapeHtml(d.name)} 받기`, 'ext-download', { plugin: d.fileName.replace(/\.js$/, '') }, 'sm')).join('')}</div>
            </div>`;

        const renderAi = () => {
            const topo = AIConnection.getStatus();
            return `
                <div class="lb-sec"><div><h2>주 모델</h2><p>기억 요약과 확장의 AI 호출에 기본으로 쓰입니다 · 구성 ${pill(topo.topology)}</p></div></div>
                <div class="lb-card">${llmProfileForm('llm', 'primary')}</div>
                <div class="lb-sec"><div><h2>보조 모델</h2><p>켜면 기억 요약과 확장 호출을 더 저렴한 모델로 돌립니다</p></div></div>
                <div class="lb-card">
                    ${fieldSwitch('auxLlm.enabled', '보조 모델 사용', '꺼져 있으면 주 모델이 모든 작업을 맡습니다')}
                    ${state.form.auxLlm?.enabled ? `<div style="margin-top:12px">${llmProfileForm('auxLlm', 'aux')}</div>` : ''}
                </div>
                ${savebar('ai')}`;
        };
        const renderEmbed = () => {
            const st = EmbeddingConnection.getStatus();
            return `
                <div class="lb-sec"><div><h2>임베딩 모델</h2><p>기억을 벡터로 바꿔 의미가 비슷한 장면을 찾아냅니다. 연결하지 않으면 키워드 기반 회상만 씁니다.</p></div>${st.configured ? pill('연결됨', 'ok') : pill('미사용', 'warn')}</div>
                <div class="lb-card">${embedForm()}</div>
                <div class="lb-help" style="margin-top:10px">모델을 바꾸면 기존 벡터는 자동으로 다시 만들어집니다(동기화마다 최대 16개씩).</div>
                ${savebar('embed')}`;
        };

        // ── Wizard ──
        const renderWizard = () => {
            const step = WIZARD_STEPS[state.step] || WIZARD_STEPS[0];
            const head = `
                <div class="lb-wiz-top"><div class="lb-brand" style="padding:0"><div class="lb-mark">⚖</div><div><b>LIBRA World Manager</b><small>처음 시작하기</small></div></div>
                    <button type="button" class="lb-icon-btn" data-action="close" title="닫기">✕</button></div>
                <div class="lb-steps">${WIZARD_STEPS.map((s, i) => `<div class="lb-step${i < state.step ? ' done' : ''}${i === state.step ? ' cur' : ''}" ${i < state.step ? `data-action="wiz-goto" data-step="${i}"` : ''}><i></i><span>${i + 1}. ${escapeHtml(s.label)}</span></div>`).join('')}</div>`;
            let body = '';
            let foot = '';
            if (step.id === 'welcome') {
                body = `
                    <div><h1>대화를 기억하는 세계,<br>필요한 기능만 골라 시작하세요.</h1>
                    <p>LIBRA 본체는 장기기억, AI 연결, 임베딩 연결, 확장 계층만 담당합니다. 서사 연출이나 인물·세계 추적 같은 기능은 독립된 확장 플러그인으로 GitHub에서 바로 내려받습니다.</p></div>
                    <div class="lb-grid">
                        <div class="lb-feature"><i>❖</i><b>장기기억</b><span>모든 턴을 요약해 저장하고, 응답마다 관련 기억을 꺼내 줍니다.</span></div>
                        <div class="lb-feature"><i>✦</i><b>AI · 임베딩 연결</b><span>한 번 연결하면 모든 확장이 같은 연결을 함께 씁니다.</span></div>
                        <div class="lb-feature"><i>⬡</i><b>확장 플러그인</b><span>필요한 기능만 설치하고, 언제든 켜고 끌 수 있습니다.</span></div>
                    </div>`;
                foot = `${btn('건너뛰기', 'wiz-skip', {}, 'ghost')}${btn('시작하기 →', 'wiz-next', {}, 'primary')}`;
            } else if (step.id === 'ai') {
                body = `<div><h1>AI 연결</h1><p>기억 요약과 확장 기능이 사용할 모델입니다. 키는 이 기기의 RisuAI 플러그인 저장소에만 보관됩니다.</p></div>
                    <div class="lb-card">${llmProfileForm('llm', 'primary')}</div>
                    <div class="lb-card">${fieldSwitch('auxLlm.enabled', '보조 모델도 따로 쓰기', '요약처럼 자주 도는 작업은 저렴한 모델에 맡깁니다')}${state.form.auxLlm?.enabled ? `<div style="margin-top:12px">${llmProfileForm('auxLlm', 'aux')}</div>` : ''}</div>`;
                foot = `${btn('← 이전', 'wiz-prev', {}, 'ghost')}<span class="lb-actions">${LLMProvider.isConfigured({ ...CORE_CONFIG, ...state.form }, 'primary') ? '' : '<span class="lb-help">나중에 설정해도 됩니다</span>'}${btn('다음 →', 'wiz-next', {}, 'primary')}</span>`;
            } else if (step.id === 'embed') {
                body = `<div><h1>임베딩 연결 <span class="lb-pill">선택</span></h1><p>의미가 비슷한 과거 장면까지 찾아내려면 임베딩 모델을 연결하세요. 건너뛰면 키워드 기반 회상만 사용합니다.</p></div>
                    <div class="lb-card">${embedForm()}</div>`;
                foot = `${btn('← 이전', 'wiz-prev', {}, 'ghost')}<span class="lb-actions">${btn('건너뛰기', 'wiz-skip-embed', {}, 'ghost')}${btn('다음 →', 'wiz-next', {}, 'primary')}</span>`;
            } else if (step.id === 'extensions') {
                if (!state.catalog && !state.catalogLoading) void loadCatalog(false);
                const cat = state.catalog;
                const picks = state.picks || new Set();
                const renderPickCard = (item) => {
                    const on = picks.has(item.pluginName);
                    const disabled = !item.installable;
                    const badge = item.tier === 'core'
                        ? `${pill('3대 확장 코어', 'gold')} ${item.recommended ? pill('권장 설치', 'ok') : ''}`
                        : (item.recommended ? pill('추천', 'gold') : '');
                    return `
                        <div class="lb-card lb-pick${on ? ' is-on' : ''}${disabled ? ' is-off' : ''}" ${disabled ? '' : `data-action="wiz-pick" data-plugin="${escapeHtml(item.pluginName)}"`}>
                            <span class="lb-check">${on ? '✓' : ''}</span>
                            <div class="lb-ext-icon" style="margin-bottom:10px">${escapeHtml(item.icon)}</div>
                            <h3 style="padding-right:26px">${escapeHtml(item.name)}</h3>
                            <p class="lb-sub" style="margin:4px 0 8px">${escapeHtml(item.description)}</p>
                            <div>${badge} ${item.installed ? pill('설치됨', 'ok') : ''} ${item.status === 'migrating' ? pill('이식 중 · 곧 제공', 'warn') : ''}</div>
                        </div>`;
                };
                const allItems = cat?.items || [];
                const coreItems = allItems.filter(i => i.tier === 'core');
                const optionalItems = allItems.filter(i => i.tier !== 'core');
                const cardsHtml = `
                    ${coreItems.length ? `<div class="lb-kicker" style="margin:12px 0 6px">3대 확장 코어 · 권장 설치</div><div class="lb-grid">${coreItems.map(renderPickCard).join('')}</div>` : ''}
                    ${optionalItems.length ? `<div class="lb-kicker" style="margin:16px 0 6px">선택 확장</div><div class="lb-grid">${optionalItems.map(renderPickCard).join('')}</div>` : ''}`;
                body = `<div><h1>어떤 확장으로 시작할까요?</h1><p>인물·서사·세계관을 담당하는 <b>3대 확장 코어 (Entity Core · Story Author · World Core)</b>는 권장 설치로 기본 선택되어 있습니다. GitHub(${escapeHtml(LIBRA_REPO.owner)}/${escapeHtml(LIBRA_REPO.name)})에서 바로 내려받으며, 필요에 따라 선택 확장을 함께 고를 수 있습니다.</p></div>
                    ${cat ? `<div class="lb-actions">${pill(cat.source === 'github' ? 'GitHub 최신 목록' : (cat.source === 'cache' ? '캐시된 목록 (오프라인)' : '내장 목록 (오프라인)'), cat.source === 'github' ? 'ok' : 'warn')}${btn('새로고침', 'catalog-refresh', {}, 'ghost sm')}</div>` : ''}
                    ${state.catalogLoading && !cat ? '<div class="lb-empty"><span class="lb-spin"></span> GitHub에서 확장 목록을 불러오는 중…</div>' : cardsHtml}`;
                foot = `${btn('← 이전', 'wiz-prev', {}, 'ghost')}${btn(`다음 → ${picks.size ? `(${picks.size}개 선택)` : ''}`, 'wiz-next', {}, 'primary')}`;
            } else {
                const f = state.form;
                const llmReady = LLMProvider.isConfigured({ ...CORE_CONFIG, ...f }, 'primary');
                const embReady = isEmbeddingConfigured({ ...CORE_CONFIG, ...f });
                const picks = [...(state.picks || [])];
                const items = (state.catalog?.items || []).filter(i => picks.includes(i.pluginName));
                const inst = state.install;
                body = `<div><h1>${inst?.done ? '준비가 끝났습니다' : '설정을 확인하세요'}</h1><p>${inst?.done ? (inst.reloading ? 'RisuAI가 플러그인을 다시 불러옵니다. 잠시 뒤 확장들이 자동으로 LIBRA에 연결됩니다.' : '이제 대화를 시작하면 LIBRA가 기억을 쌓기 시작합니다.') : '설치를 누르면 설정을 저장하고 선택한 확장을 설치합니다. RisuAI가 플러그인 추가 허용을 물으면 승인해 주세요.'}</p></div>
                    <div class="lb-sum">
                        <div class="lb-sum-row"><span>✦ AI 연결 · ${escapeHtml(providerInfo(f.llm.provider)?.label || f.llm.provider)} ${escapeHtml(canonicalProvider(f.llm.provider) === 'risuai_aux' ? describeRisuLlmTarget(f.llm) : (f.llm.model || ''))}</span>${llmReady ? pill('준비됨', 'ok') : pill('나중에 설정', 'warn')}</div>
                        <div class="lb-sum-row"><span>⌬ 임베딩 · ${embReady ? `${escapeHtml(providerInfo(f.embed.provider)?.label || f.embed.provider)} ${escapeHtml(f.embed.model || '')}` : '사용 안 함'}</span>${embReady ? pill('준비됨', 'ok') : pill('키워드 회상', 'warn')}</div>
                        ${items.length ? items.map(i => {
                            const r = inst?.results?.find(x => x.pluginName === i.pluginName);
                            const st = r ? (r.ok ? pill(r.updated ? '업데이트됨' : '설치됨', 'ok') : pill(r.reason === 'declined' ? '거절됨' : (r.reason === 'db_write_denied' ? '수동 설치 필요' : '실패'), 'bad')) : (i.installed ? pill('이미 설치됨', 'blue') : pill('설치 예정', 'gold'));
                            return `<div class="lb-sum-row"><span>${escapeHtml(i.icon)} ${escapeHtml(i.name)} <span class="lb-dim lb-mono">v${escapeHtml(i.version)}</span></span>${st}</div>`;
                        }).join('') : '<div class="lb-sum-row"><span>⬡ 확장 없이 시작</span>' + pill('나중에 추가 가능') + '</div>'}
                    </div>
                    ${inst?.manual ? renderManualInstall(inst) : ''}
                    ${inst?.error ? `<div class="lb-result bad">${escapeHtml(inst.error)}</div>` : ''}`;
                foot = inst?.done
                    ? `<span></span>${btn('LIBRA 열기', 'wiz-done', {}, 'primary')}`
                    : `${btn('← 이전', 'wiz-prev', {}, 'ghost')}${btn(items.some(i => !i.installed) ? '설치하고 시작하기' : '시작하기', 'wiz-finish', { profile: 'wizard' }, 'primary')}`;
            }
            return `<div class="lb-wiz">${head}${body}<div class="lb-wiz-foot">${foot}</div></div>`;
        };

        // ── Render ──
        const renderHub = () => {
            const page = PAGES.find(p => p.id === state.page) || PAGES[0];
            const inMemSettings = page.id === 'memory' && state.memSettingsOpen;
            const topTitle = inMemSettings ? '기억 설정' : page.title;
            const topDesc = inMemSettings ? '장기기억 요약, 회상, 백업 및 이전 설정을 관리합니다' : page.desc;
            const body = inMemSettings
                ? renderMemorySettings()
                : { home: renderHome, memory: renderMemory, extensions: renderExtensions, ai: renderAi, embed: renderEmbed }[page.id]();
            const memSettingsBtn = page.id === 'memory'
                ? btn(isDirty('memory') ? '⚙ 설정 •' : '⚙ 설정', 'mem-settings-toggle', {}, inMemSettings ? 'primary sm' : 'sm')
                : '';
            return `<div class="lb-shell">${renderSidebar()}<main class="lb-main">
                <header class="lb-top"><div><h1>${escapeHtml(topTitle)}</h1><p>${escapeHtml(topDesc)}</p></div>
                <div class="lb-top-right">${memSettingsBtn}<button type="button" class="lb-icon-btn" data-action="close" title="닫기 (Esc)">✕</button></div></header>
                <div class="lb-content" data-scroll="1">${body}</div></main></div>`;
        };
        const render = () => {
            renderQueued = false;
            if (!state.open || !root) return;
            const scroller = root.querySelector('[data-scroll="1"], .lb-wiz');
            const scrollTop = scroller ? scroller.scrollTop : 0;
            const memScroller = root.querySelector('[data-mem-scroll="1"]');
            const memScrollTop = state.memView.resetScroll ? 0 : (memScroller ? memScroller.scrollTop : 0);
            const goBottom = Boolean(state.memView.scrollToBottom);
            state.memView.resetScroll = false;
            state.memView.scrollToBottom = false;
            const focusEl = root.querySelector(':focus');
            const focusPath = focusEl?.getAttribute?.('data-bind') || '';
            const focusMemSearch = focusEl?.getAttribute?.('data-mem-search') === '1';
            root.innerHTML = `${state.mode === 'wizard' ? renderWizard() : renderHub()}<div class="lb-toast" data-toast="1"></div>`;
            const nextScroller = root.querySelector('[data-scroll="1"], .lb-wiz');
            if (nextScroller) nextScroller.scrollTop = scrollTop;
            const nextMemScroller = root.querySelector('[data-mem-scroll="1"]');
            if (nextMemScroller) nextMemScroller.scrollTop = goBottom ? (nextMemScroller.scrollHeight || 0) : memScrollTop;
            if (focusPath) {
                try { root.querySelector(`[data-bind="${focusPath}"]`)?.focus?.(); } catch (_) {}
            } else if (focusMemSearch) {
                try { root.querySelector('[data-mem-search="1"]')?.focus?.(); } catch (_) {}
            }
        };
        const requestRender = () => {
            if (renderQueued || !state.open) return;
            renderQueued = true;
            Promise.resolve().then(render);
        };
        const toast = (message, kind = '') => {
            const node = root?.querySelector?.('[data-toast="1"]');
            if (!node) return;
            node.textContent = String(message || '');
            node.className = `lb-toast on ${kind}`;
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => { node.className = 'lb-toast'; }, 2800);
        };

        // ── Actions ──
        const withBusy = async (key, fn) => {
            if (state.busy[key]) return undefined;
            state.busy[key] = true;
            requestRender();
            try {
                return await fn();
            } finally {
                delete state.busy[key];
                requestRender();
            }
        };
        const coerceForm = (section) => {
            const src = state.form[section];
            const out = src && typeof src === 'object' ? clone(src) : src;
            if (section === 'memory' && out && typeof out === 'object') {
                out.sourceIgnoreTags = normalizeSourceIgnoreTags(out.sourceIgnoreTags);
                if (out.sourceRules === undefined) out.sourceRules = clone(CORE_CONFIG.memory.sourceRules);
            }
            return out;
        };
        const saveSection = async (sectionKey) => {
            const patch = {};
            (SECTIONS[sectionKey] || []).forEach((k) => { patch[k] = coerceForm(k); });
            await ConfigStore.update(patch);
            const fresh = freshForm();
            (SECTIONS[sectionKey] || []).forEach((k) => { state.form[k] = fresh[k]; });
            LinkBridge.broadcast('core.settings.changed', { sections: SECTIONS[sectionKey] });
            toast('저장했습니다', 'ok');
        };
        const draftConfig = () => ({ ...CORE_CONFIG, llm: coerceForm('llm'), auxLlm: coerceForm('auxLlm'), embed: coerceForm('embed') });
        const downloadJson = (fileName, data) => {
            const d = doc();
            const blob = new (d?.defaultView?.Blob || Blob)([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const URL_ = d?.defaultView?.URL || URL;
            const href = URL_.createObjectURL(blob);
            const a = d.createElement('a');
            a.href = href;
            a.download = fileName;
            d.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL_.revokeObjectURL(href), 4000);
        };

        const ACTIONS = {
            nav: async (el) => { state.page = el.dataset.page || 'home'; state.mode = 'hub'; state.memSettingsOpen = false; if (state.page === 'memory' || state.page === 'home') void loadMemStatus(true); },
            'mem-settings-toggle': async () => { state.memSettingsOpen = !state.memSettingsOpen; if (state.memSettingsOpen && state.araya === null) { state.araya = false; void loadAraya(); } },
            'mem-settings-close': async () => { state.memSettingsOpen = false; },
            close: async () => close(),
            noop: async () => undefined,
            reveal: async (el) => { const p = el.dataset.path; state.reveal[p] = !state.reveal[p]; },
            'open-wizard': async () => { state.mode = 'wizard'; state.step = 0; state.install = null; },
            save: async (el) => withBusy(`save:${el.dataset.section}`, () => saveSection(el.dataset.section)),
            revert: async (el) => {
                const fresh = freshForm();
                (SECTIONS[el.dataset.section] || []).forEach((k) => { state.form[k] = fresh[k]; });
            },
            'use-risu-aux': async (el) => {
                const base = el.dataset.base === 'auxLlm' ? 'auxLlm' : 'llm';
                const profile = el.dataset.profile === 'aux' ? 'aux' : 'primary';
                const prev = state.form[base] || {};
                state.form[base] = {
                    ...prev,
                    ...(base === 'auxLlm' ? { enabled: true } : {}),
                    provider: 'risuai_aux',
                    risuMode: prev.risuMode || 'otherAx',
                    timeout: Math.max(5000, Number(prev.timeout || 60000))
                };
                delete state.results[`llm:${profile}`];
            },
            'test-llm': async (el) => {
                const profile = el.dataset.profile === 'aux' ? 'aux' : 'primary';
                await withBusy(`test-llm:${profile}`, async () => {
                    try {
                        const cfg = draftConfig();
                        if (profile === 'aux') cfg.auxLlm = { ...cfg.auxLlm, enabled: true };
                        const r = await LLMProvider.testConnection(cfg, profile);
                        state.results[`llm:${profile}`] = r.ok
                            ? { ok: true, text: `연결 성공 · ${r.latencyMs}ms · "${r.content}"` }
                            : { ok: false, text: '응답이 비어 있습니다. 모델 이름과 키를 확인하세요.' };
                    } catch (err) {
                        state.results[`llm:${profile}`] = { ok: false, text: `연결 실패 · ${err?.message || err}` };
                    }
                });
            },
            'list-models': async (el) => {
                const profile = el.dataset.profile === 'aux' ? 'aux' : 'primary';
                await withBusy(`list-models:${profile}`, async () => {
                    try {
                        const preset = coerceForm(profile === 'aux' ? 'auxLlm' : 'llm');
                        const models = await LLMProvider.listModels(preset, {});
                        state.models[profile] = (models || []).map(m => m.id).filter(Boolean).slice(0, 400);
                        state.results[`llm:${profile}`] = { ok: true, text: `모델 ${state.models[profile].length}개를 불러왔습니다. 모델 칸에서 고르세요.` };
                    } catch (err) {
                        state.results[`llm:${profile}`] = { ok: false, text: `모델 목록 실패 · ${err?.message || err}` };
                    }
                });
            },
            'test-embed': async () => withBusy('test-embed:embed', async () => {
                try {
                    const r = await LLMProvider.testEmbeddingConnection(draftConfig());
                    state.results.embed = r.ok ? { ok: true, text: `연결 성공 · ${r.dims}차원 · ${r.latencyMs}ms` } : { ok: false, text: '벡터를 받지 못했습니다.' };
                } catch (err) {
                    state.results.embed = { ok: false, text: `연결 실패 · ${err?.message || err}` };
                }
            }),
            'mem-refresh': async () => { state.memStatus = null; state.viewer = null; state.araya = null; await loadMemStatus(true); },
            'mem-sync': async () => withBusy('mem-sync:', async () => {
                const r = await LongTermMemory.syncNow().catch(err => ({ ok: false, error: String(err?.message || err) }));
                if (r?.ok === false) toast(`동기화 실패 · ${r.error || r.reason}`, 'bad');
                else if (r?.skipped) toast(r.reason === 'no_active_chat' ? '열린 채팅이 없습니다' : `건너뜀 · ${r.reason}`);
                else toast(`동기화 완료 · 요약 ${r?.summarizedL0 || 0} · 에피소드 ${r?.consolidatedEps || 0}`, 'ok');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
            }),
            'mem-filter': async (el) => {
                state.memView.filter = el.dataset.val || 'turns';
                state.memView.expandedId = '';
                state.memView.editingId = '';
                state.memView.editDraft = '';
                state.memView.limit = 60;
                state.memView.resetScroll = true;
            },
            'mem-fav-only': async () => {
                state.memView.favOnly = !state.memView.favOnly;
                state.memView.limit = 60;
                state.memView.resetScroll = true;
            },
            'mem-more': async () => {
                state.memView.limit = (state.memView.limit || 60) + 60;
            },
            'mem-scroll-top': async () => {
                state.memView.resetScroll = true;
                state.memView.scrollToBottom = false;
            },
            'mem-scroll-bottom': async () => {
                state.memView.scrollToBottom = true;
                state.memView.resetScroll = false;
            },
            'mem-toggle': async (el) => {
                const id = el.dataset.id || '';
                state.memView.expandedId = state.memView.expandedId === id ? '' : id;
                state.memView.editingId = '';
                state.memView.editDraft = '';
            },
            'mem-edit': async (el) => {
                const id = el.dataset.id || '';
                const isEp = el.dataset.ep === '1';
                const pool = isEp ? (state.viewer?.episodes || []) : (state.viewer?.records || []);
                const item = pool.find(x => x.id === id);
                state.memView.expandedId = id;
                state.memView.editingId = id;
                state.memView.editDraft = item ? (LongTermMemory.formatPacket(item.packet) || '') : '';
            },
            'mem-cancel-edit': async () => {
                state.memView.editingId = '';
                state.memView.editDraft = '';
            },
            'mem-save-pkt': async (el) => {
                const id = el.dataset.id || '';
                const isEp = el.dataset.ep === '1';
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) throw new Error('열린 채팅을 찾을 수 없습니다.');
                await LongTermMemory.saveManualPacket(chatKey, id, state.memView.editDraft || '', isEp, state.viewer?.label || '');
                state.memView.editingId = '';
                state.memView.editDraft = '';
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast('편집 내용을 저장하고 잠갔습니다', 'ok');
            },
            'mem-fav': async (el) => {
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                await LongTermMemory.toggleFlag(chatKey, el.dataset.id || '', 'favorite', el.dataset.ep === '1', state.viewer?.label || '');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
            },
            'mem-mute': async (el) => {
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                const res = await LongTermMemory.toggleFlag(chatKey, el.dataset.id || '', 'muted', el.dataset.ep === '1', state.viewer?.label || '');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast(res.value ? '기억에서 제외했습니다' : '다시 기억에 포함했습니다', 'ok');
            },
            'mem-lock': async (el) => {
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                const res = await LongTermMemory.toggleFlag(chatKey, el.dataset.id || '', 'locked', el.dataset.ep === '1', state.viewer?.label || '');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast(res.value ? '기억을 잠갔습니다' : '잠금을 해제했습니다', 'ok');
            },
            'mem-del': async (el) => {
                const id = el.dataset.id || '';
                const isEp = el.dataset.ep === '1';
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '이 기억 기록을 삭제할까요?', confirmLabel: '삭제' }))) return;
                await LongTermMemory.deleteItem(chatKey, id, isEp, state.viewer?.label || '');
                if (state.memView.expandedId === id) state.memView.expandedId = '';
                state.memView.editingId = '';
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast('기억을 삭제했습니다', 'ok');
            },
            'mem-reanalyze': async (el) => withBusy(`mem-reanalyze:${el.dataset.id || ''}`, async () => {
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                await LongTermMemory.reanalyzeTurn(chatKey, el.dataset.id || '', state.viewer?.label || '');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast('턴을 다시 분석했습니다', 'ok');
            }),
            'mem-resum': async (el) => withBusy(`mem-resum:${el.dataset.id || ''}`, async () => {
                const chatKey = state.viewer?.chatKey || '';
                if (!chatKey) return;
                await LongTermMemory.resummarizeEpisode(chatKey, el.dataset.id || '', state.viewer?.label || '');
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast('에피소드를 다시 묶었습니다', 'ok');
            }),
            'mem-prune-dormant': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '리롤이나 분기로 버려진 비활성 기록을 정리할까요?', confirmLabel: '정리' }))) return;
                const dropped = await LongTermMemory.pruneDormant();
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
                toast(`비활성 기록 ${Number(dropped || 0)}건을 정리했습니다`, 'ok');
            },
            'mem-reset-cut': async () => {
                await LongTermMemory.resetContextCut();
                state.memStatus = null;
                await loadMemStatus(true);
                toast('컨텍스트 커터 위치를 초기화했습니다', 'ok');
            },
            'mem-reanalyze-recent': async () => withBusy('mem-reanalyze-recent:', async () => {
                const r = await LongTermMemory.reanalyzeRecent(5);
                state.results.maint = { ok: r?.ok !== false, text: `최근 턴 ${Number(r?.updated || 0)}건 다시 분석했습니다.` };
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
            }),
            'mem-reanalyze-all': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '잠금 해제된 모든 활성 턴을 다시 분석할까요? 시간이 걸릴 수 있습니다.', confirmLabel: '다시 분석' }))) return;
                await withBusy('mem-reanalyze-all:', async () => {
                    const r = await LongTermMemory.reanalyzeAll();
                    state.results.maint = { ok: r?.ok !== false, text: `전체 ${Number(r?.updated || 0)}/${Number(r?.total || 0)}턴 다시 분석했습니다.` };
                    state.memStatus = null;
                    state.viewer = null;
                    await loadMemStatus(true);
                });
            },
            'mem-resum-now': async () => withBusy('mem-resum-now:', async () => {
                const r = await LongTermMemory.resummarizeNow({});
                state.results.maint = { ok: r?.ok !== false, text: `에피소드 ${Number(r?.created || 0)}개 생성했습니다.` };
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
            }),
            'mem-clear-emb': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '현재 채팅의 저장된 임베딩 벡터를 모두 지울까요?', confirmLabel: '지우기' }))) return;
                const r = await LongTermMemory.clearEmbeddingCache({});
                state.results.maint = { ok: true, text: `저장된 벡터 ${Number(r?.cleared || 0)}건을 비웠습니다.` };
                state.memStatus = null;
                await loadMemStatus(true);
            },
            'sr-add': async () => {
                if (!state.srDraft) return;
                state.srDraft.rows.push({ custom: false, value: '', open: '', close: '', action: 'ignoredTags', control: null });
            },
            'sr-del': async (el) => {
                if (!state.srDraft) return;
                const idx = Number(el.dataset.idx);
                if (idx >= 0) state.srDraft.rows.splice(idx, 1);
                if (!state.srDraft.rows.length) state.srDraft.rows.push({ custom: false, value: '', open: '', close: '', action: 'ignoredTags', control: null });
                state.srStatus = '변경한 규칙을 적용해 주세요.';
            },
            'sr-reset': async () => {
                const def = defaultSourceRules();
                await ConfigStore.update({ memory: { sourceRules: def, sourceIgnoreTags: def.ignoredTags.filter(x => typeof x === 'string') } });
                if (state.form?.memory) {
                    state.form.memory.sourceRules = clone(def);
                    state.form.memory.sourceIgnoreTags = def.ignoredTags.filter(x => typeof x === 'string').join('\n');
                }
                state.srDraft = null;
                state.srPreview = null;
                state.srStatus = '기본 규칙으로 복원했습니다.';
                toast('기본 원문 규칙을 복원했습니다', 'ok');
            },
            'sr-quick': async (el) => {
                if (!state.srDraft) return;
                const nm = el.dataset.name || '';
                const rows = state.srDraft.rows.filter(r => (r.custom ? (r.open.trim() || r.close.trim()) : r.value.trim()));
                if (nm.startsWith('@') && SOURCE_CONTROL_FORMS[nm.slice(1)]) {
                    const k = nm.slice(1);
                    const cf = SOURCE_CONTROL_FORMS[k];
                    rows.push({ custom: true, open: cf.open, close: cf.close, action: 'ignoredTags', control: k, value: '' });
                } else if (nm) {
                    rows.push({ custom: false, value: nm, open: '', close: '', action: 'ignoredTags', control: null });
                }
                rows.push({ custom: false, value: '', open: '', close: '', action: 'ignoredTags', control: null });
                state.srDraft.rows = rows;
                state.srStatus = '변경한 규칙을 적용해 주세요.';
            },
            'sr-apply': async () => {
                const sr = draftToSourceRules(state.srDraft?.rows || []);
                const strTags = sr.ignoredTags.filter(x => typeof x === 'string');
                await ConfigStore.update({ memory: { sourceRules: sr, sourceIgnoreTags: strTags } });
                if (state.form?.memory) {
                    state.form.memory.sourceRules = clone(sr);
                    state.form.memory.sourceIgnoreTags = strTags.join('\n');
                }
                state.srDraft = null;
                state.srStatus = '규칙을 적용했습니다.';
                toast('원문 분석 규칙을 적용했습니다', 'ok');
            },
            'sr-preview': async () => {
                const scope = await LongTermMemory.resolveScope(false).catch(() => null);
                const msgs = Array.isArray(scope?.chat?.message) ? scope.chat.message.map(m => String(m?.data ?? m?.content ?? m?.text ?? '')).filter(Boolean) : [];
                const sr = draftToSourceRules(state.srDraft?.rows || []);
                if (!msgs.length) {
                    state.srPreview = { label: '채팅 비어 있음', text: '', warnings: [] };
                    return;
                }
                const last = msgs[msgs.length - 1].replace(/```(?:[a-z0-9_-]+)?\s*\r?\n?\s*<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)\s*\r?\n?```|<!--\s*(?:ARAYA_PKT|LIBRA_PKT)[\s\S]*?(?:-->|$)/gi, '');
                const pj = projectSourceRules(last, sr);
                state.srPreview = { label: `최근 메시지 #${msgs.length}`, text: pj.text.replace(/\r\n/g, '\n').trim(), warnings: pj.warnings };
            },
            'sr-scan': async () => {
                const scope = await LongTermMemory.resolveScope(false).catch(() => null);
                const msgs = Array.isArray(scope?.chat?.message) ? scope.chat.message.map(m => String(m?.data ?? m?.content ?? m?.text ?? '')).filter(Boolean) : [];
                const sr = draftToSourceRules(state.srDraft?.rows || []);
                state.srScan = scanChatSourceTags(msgs, sr);
            },
            'rx-refresh': async () => {
                await LongTermMemory.refreshModuleRegex();
                await loadRegexState(true);
                toast('모듈 정규식을 새로고침했습니다', 'ok');
            },
            'rx-upload': async () => { root?.querySelector?.('[data-file="rx-upload"]')?.click?.(); },
            'rx-clear': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '이 채팅에 올린 정규식을 초기화할까요?', confirmLabel: '지우기' }))) return;
                await LongTermMemory.clearChatRegex();
                await loadRegexState(false);
                toast('올린 정규식을 초기화했습니다', 'ok');
            },
            'mem-export': async () => withBusy('mem-export:', async () => {
                try {
                    const data = await LongTermMemory.exportBackup({});
                    const stamp = new Date().toISOString().slice(0, 10);
                    downloadJson(`libra-memory-${stamp}.json`, data);
                    const extCnt = Object.keys(data?.extensions || {}).length;
                    state.results.backup = { ok: true, text: `턴 ${data.records.length}개 · 에피소드 ${data.episodes.length}개${extCnt ? ` · 확장 ${extCnt}개` : ''}를 내보냈습니다.` };
                } catch (err) {
                    state.results.backup = { ok: false, text: `내보내기 실패 · ${err?.message || err}` };
                }
            }),
            'mem-import': async () => { state.importMode = 'migrate'; root?.querySelector?.('[data-file="mem-import"]')?.click?.(); },
            'mem-restore': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '백업 파일로 현재 채팅의 기억을 복원할까요? 같은 ID의 기존 기록은 백업 내용으로 덮어씁니다.', confirmLabel: '복원' }))) return;
                state.importMode = 'restore';
                root?.querySelector?.('[data-file="mem-import"]')?.click?.();
            },
            'cfg-export': async () => withBusy('cfg-export:', async () => {
                try {
                    const data = await LongTermMemory.exportGlobalBackup({});
                    const stamp = new Date().toISOString().slice(0, 10);
                    downloadJson(`libra-settings-${stamp}.json`, data);
                    const extCnt = Object.keys(data?.extensions || {}).length;
                    state.results.globalBackup = { ok: true, text: `본체 설정 · 확장 ${extCnt}개를 내보냈습니다 (API 키 제외).` };
                } catch (err) {
                    state.results.globalBackup = { ok: false, text: `내보내기 실패 · ${err?.message || err}` };
                }
            }),
            'cfg-import': async () => {
                if (!(await showLibraDialogModal({ kind: 'confirm', message: '전역 설정 백업으로 본체·확장 설정을 복원할까요? 현재 기기의 API 키는 유지됩니다.', confirmLabel: '복원' }))) return;
                root?.querySelector?.('[data-file="cfg-import"]')?.click?.();
            },
            'araya-takeover': async () => withBusy('araya-takeover:', async () => {
                try {
                    const r = await LongTermMemory.takeoverAllAraya();
                    state.results.araya = { ok: r?.ok !== false, text: `인계 ${r?.inheritedChats || 0} · 건너뜀 ${r?.skippedChats || 0} · 실패 ${r?.failedChats || 0}` };
                } catch (err) {
                    state.results.araya = { ok: false, text: String(err?.message || err) };
                }
                await loadAraya();
                state.memStatus = null;
                state.viewer = null;
                await loadMemStatus(true);
            }),
            'ext-expand': async (el) => { const id = el.dataset.ext; state.expanded = state.expanded === id ? '' : id; delete state.extForms[id]; },
            'ext-open': async (el) => {
                const res = await ExtensionKernel.openUiApp(el.dataset.ext, {});
                if (res?.ok === false) toast(`열 수 없습니다 · ${res.reason || res.error || ''}`, 'bad');
            },
            'ext-save': async (el) => withBusy(`ext-save:${el.dataset.ext}`, async () => {
                const id = el.dataset.ext;
                await ExtensionKernel.updateSettings(id, state.extForms[id] || {});
                delete state.extForms[id];
                toast('확장 설정을 저장했습니다', 'ok');
            }),
            'ext-reset': async (el) => {
                const ext = ExtensionKernel.get(el.dataset.ext);
                if (!ext) return;
                state.extForms[ext.id] = Object.fromEntries((ext.settingsSchema || []).map(f => [f.key, f.defaultValue]));
            },
            'ext-install': async (el) => withBusy(`ext-install:${el.dataset.plugin}`, async () => {
                const name = el.dataset.plugin;
                const r = await Installer.install([name], {});
                const one = r.results.find(x => x.pluginName === name);
                state.results[`install:${name}`] = one?.ok
                    ? { ok: true, text: `${one.updated ? '업데이트' : '설치'} 완료 · RisuAI가 플러그인을 다시 불러옵니다` }
                    : { ok: false, text: one?.reason === 'db_write_denied' ? '자동 설치가 허용되지 않았습니다. 아래 수동 설치를 이용하세요.' : `실패 · ${one?.reason || r.reason || '알 수 없음'}` };
                if (r.manual) state.install = { manual: true, downloads: r.downloads };
                await loadCatalog(true);
            }),
            'ext-download': async (el) => withBusy(`ext-download:${el.dataset.plugin}`, async () => {
                const r = await Installer.downloadToDevice(el.dataset.plugin).catch(err => ({ ok: false, reason: String(err?.message || err) }));
                toast(r.ok ? `${r.fileName} 파일을 저장했습니다. RisuAI 플러그인 메뉴에서 가져오세요.` : `받기 실패 · ${r.reason || ''}`, r.ok ? 'ok' : 'bad');
            }),
            'ext-uninstall': async (el) => {
                const name = el.dataset.plugin;
                if (!(await showLibraDialogModal({ kind: 'confirm', message: `${name} 플러그인을 RisuAI에서 제거할까요?\n확장이 저장한 데이터는 남아 있어 다시 설치하면 이어서 씁니다.`, confirmLabel: '제거' }))) return;
                await withBusy(`ext-uninstall:${name}`, async () => {
                    const r = await Installer.uninstall(name);
                    toast(r.ok ? '제거했습니다' : `제거 실패 · ${r.reason}`, r.ok ? 'ok' : 'bad');
                    await loadCatalog(true);
                });
            },
            'catalog-refresh': async () => { state.catalog = null; await loadCatalog(true); },
            'ext-ipc-allow': async (el) => withBusy(`ext-ipc:${el.dataset.plugin || ''}`, async () => {
                const name = el.dataset.plugin || '';
                const r = await Installer.allowExternalIpc(name);
                state.results['ext-ipc'] = r.ok
                    ? { ok: true, text: r.alreadyBuiltin ? `${name}은(는) 이미 공식 기본 허용 목록에 있습니다.` : `${name} IPC 연결을 허용했습니다. 플러그인을 다시 불러옵니다.` }
                    : { ok: false, text: r.reason === 'db_write_denied' ? `자동 수정 권한이 거부되었습니다. LIBRA 본체 상단에 다음 줄을 추가하세요: ${r.manualLine}` : `허용 실패 · ${r.reason}` };
                await loadCatalog(true);
            }),
            'ext-ipc-add': async () => withBusy('ext-ipc:add', async () => {
                const name = String(state.extIpcInput || '').trim();
                const r = await Installer.allowExternalIpc(name);
                if (r.ok) state.extIpcInput = '';
                state.results['ext-ipc'] = r.ok
                    ? { ok: true, text: `${name} IPC 연결을 허용했습니다.` }
                    : { ok: false, text: r.reason === 'db_write_denied' ? `자동 수정 권한이 거부되었습니다. 수동 추가: ${r.manualLine}` : `허용 실패 · ${r.reason}` };
                await loadCatalog(true);
            }),
            'ext-ipc-revoke': async (el) => withBusy(`ext-ipc:${el.dataset.plugin || ''}`, async () => {
                const name = el.dataset.plugin || '';
                const r = await Installer.revokeExternalIpc(name);
                state.results['ext-ipc'] = r.ok ? { ok: true, text: `${name} IPC 허용을 해제했습니다.` } : { ok: false, text: `해제 실패 · ${r.reason}` };
                await loadCatalog(true);
            }),
            'ext-ipc-sync': async () => withBusy('ext-ipc:sync', async () => {
                const r = await Installer.syncCoreIpcHeader();
                state.results['ext-ipc'] = r.ok
                    ? { ok: true, text: `본체 //@allowed-ipc 헤더 동기화 완료 (${r.allowed.length}건)` }
                    : { ok: false, text: r.reason === 'db_write_denied' ? `권한 거부 · 수동 추가: ${r.manualLine}` : `동기화 실패 · ${r.reason}` };
                await loadCatalog(true);
            }),
            'ext-reg-add': async () => withBusy('ext-reg:add', async () => {
                const url = String(state.extRegInput || '').trim();
                const r = await Installer.addCustomRegistry(url);
                state.extRegInput = '';
                state.results['ext-reg'] = { ok: true, text: `외부 레지스트리를 등록했습니다 (${r.count}개 확장 발견)` };
                state.catalog = null;
                await loadCatalog(true);
            }),
            'ext-reg-remove': async (el) => withBusy('ext-reg:remove', async () => {
                await Installer.removeCustomRegistry(el.dataset.url || '');
                state.results['ext-reg'] = { ok: true, text: '커스텀 레지스트리를 제거했습니다.' };
                state.catalog = null;
                await loadCatalog(true);
            }),
            'self-check': async () => withBusy('self-check:', async () => {
                const r = await ExtensionKernel.selfCheck();
                const entries = Object.entries(r);
                const bad = entries.filter(([, v]) => v?.ok === false);
                state.results['self-check'] = { ok: bad.length === 0, text: entries.length ? (bad.length ? `문제 ${bad.length}건 · ${bad.map(([k, v]) => `${k}: ${v.error || 'fail'}`).join(' / ')}` : `확장 ${entries.length}개 모두 정상`) : '점검할 확장이 없습니다' };
            }),
            // Wizard
            'wiz-next': async () => { state.step = Math.min(WIZARD_STEPS.length - 1, state.step + 1); await persistWizardStep(); },
            'wiz-prev': async () => { state.step = Math.max(0, state.step - 1); },
            'wiz-goto': async (el) => { state.step = Math.max(0, Math.min(state.step, Number(el.dataset.step) || 0)); },
            'wiz-skip-embed': async () => { state.form.embed = { ...state.form.embed, key: '', model: '' }; state.step += 1; },
            'wiz-pick': async (el) => {
                const name = el.dataset.plugin;
                if (!state.picks) state.picks = new Set();
                if (state.picks.has(name)) state.picks.delete(name);
                else state.picks.add(name);
            },
            'wiz-skip': async () => {
                await ConfigStore.update({ setup: { completed: true, completedAt: Date.now(), step: 'skipped' } });
                state.mode = 'hub';
                state.page = 'home';
            },
            'wiz-finish': async () => withBusy('wiz-finish:wizard', finishWizard),
            'wiz-done': async () => { state.mode = 'hub'; state.page = 'home'; state.install = null; void loadMemStatus(true); },
            'dock-refresh': async () => {
                const ok = await LibraBookDock.refresh();
                toast(ok ? '책장 플로팅바를 다시 표시했습니다' : '호스트 화면(getRootDocument)에 연결할 수 없습니다', ok ? 'ok' : 'warn');
            },
            'dock-open-launchpad': async () => { LibraGUI.close({ keepContainer: true }); await LibraBookDock.openLaunchpad(); },
            'dock-reset-pos': async () => { await LibraBookDock.resetPosition(); toast('플로팅바 위치를 기본값으로 되돌렸습니다', 'ok'); },
            'perms-request-all': async () => withBusy('perms-request-all:', async () => {
                const res = await LibraPermissions.requestAll({ force: true });
                if (res.results.mainDom && LibraBookDock.getState().enabled && !LibraBookDock.getState().mounted) {
                    await LibraBookDock.refresh({ force: true }).catch(() => false);
                }
                toast(res.allGranted ? '필요한 권한이 모두 허용되었습니다' : `일부 권한이 거부되었습니다 (${res.denied.join(', ')})`, res.allGranted ? 'ok' : 'warn');
            })
        };
        const persistWizardStep = async () => {
            await ConfigStore.update({ setup: { step: WIZARD_STEPS[state.step]?.id || '', selected: [...(state.picks || [])] } }).catch(() => undefined);
        };
        const finishWizard = async () => {
            const picks = [...(state.picks || [])];
            await ConfigStore.update({ llm: coerceForm('llm'), auxLlm: coerceForm('auxLlm'), embed: coerceForm('embed'), setup: { selected: picks, step: 'installing' } });
            state.form = freshForm();
            const toInstall = (state.catalog?.items || []).filter(i => picks.includes(i.pluginName) && i.installable && !i.installed).map(i => i.pluginName);
            let report = { done: true, results: [], reloading: false };
            if (toInstall.length) {
                // Persist completion first: a successful install reloads every plugin, this one included.
                await ConfigStore.update({ setup: { completed: true, completedAt: Date.now(), step: 'done', pendingInstall: toInstall } });
                const r = await Installer.install(toInstall, { reloadDelayMs: 2200 });
                report = { done: true, results: r.results, reloading: Boolean(r.reloading), manual: Boolean(r.manual), downloads: r.downloads || [] };
                await ConfigStore.update({ setup: { pendingInstall: r.results.filter(x => !x.ok).map(x => x.pluginName) } }).catch(() => undefined);
                if (!r.ok && !r.manual) report.error = '선택한 확장을 설치하지 못했습니다. 확장 탭에서 다시 시도할 수 있습니다.';
            } else {
                await ConfigStore.update({ setup: { completed: true, completedAt: Date.now(), step: 'done', pendingInstall: [] } });
            }
            state.install = report;
            ActivityLog.complete('처음 시작하기 완료');
        };

        const onClick = async (ev) => {
            const el = ev.target?.closest?.('[data-action]');
            if (!el || !root?.contains?.(el) || el.disabled) return;
            const fn = ACTIONS[el.getAttribute('data-action')];
            if (!fn) return;
            ev.preventDefault?.();
            try {
                await fn(el);
            } catch (err) {
                toast(`오류 · ${err?.message || err}`, 'bad');
                console.warn('[LIBRA] GUI action failed:', err);
            }
            requestRender();
        };
        const readInputValue = (el) => {
            if (el.type === 'checkbox') return Boolean(el.checked);
            if (el.type === 'number') return el.value === '' ? '' : Number(el.value);
            return el.value;
        };
        const onInput = (ev) => {
            const el = ev.target;
            if (!el || !root?.contains?.(el)) return;
            const path = el.getAttribute?.('data-bind');
            if (path) {
                setPath(state.form, path, readInputValue(el));
                return;
            }
            const tempKey = el.getAttribute?.('data-temp-bind');
            if (tempKey && Object.prototype.hasOwnProperty.call(state, tempKey)) {
                state[tempKey] = el.value || '';
                return;
            }
            if (el.getAttribute?.('data-mem-search') === '1') {
                state.memView.search = el.value || '';
                state.memView.limit = 60;
                const info = getFilteredViewerItems();
                const listEl = root.querySelector?.('[data-mem-list="1"]');
                const scrollEl = root.querySelector?.('[data-mem-scroll="1"]');
                const countEl = root.querySelector?.('[data-mem-count="1"]');
                if (scrollEl) scrollEl.scrollTop = 0;
                if (countEl) countEl.textContent = formatViewerCount(info);
                if (listEl) listEl.innerHTML = renderMemoryViewerList(info);
                else requestRender();
                return;
            }
            if (el.getAttribute?.('data-mem-edit-input') === '1') {
                state.memView.editDraft = el.value || '';
                return;
            }
            if (el.getAttribute?.('data-sr-val') !== null && state.srDraft) {
                const idx = Number(el.getAttribute('data-sr-val'));
                if (state.srDraft.rows[idx]) {
                    state.srDraft.rows[idx].value = el.value || '';
                    state.srStatus = '변경한 규칙을 적용해 주세요.';
                }
                return;
            }
            if (el.getAttribute?.('data-sr-open') !== null && state.srDraft) {
                const idx = Number(el.getAttribute('data-sr-open'));
                if (state.srDraft.rows[idx]) {
                    state.srDraft.rows[idx].open = el.value || '';
                    state.srStatus = '변경한 규칙을 적용해 주세요.';
                }
                return;
            }
            if (el.getAttribute?.('data-sr-close') !== null && state.srDraft) {
                const idx = Number(el.getAttribute('data-sr-close'));
                if (state.srDraft.rows[idx]) {
                    state.srDraft.rows[idx].close = el.value || '';
                    state.srStatus = '변경한 규칙을 적용해 주세요.';
                }
                return;
            }
            if (el.getAttribute?.('data-sr-act') !== null && state.srDraft) {
                const idx = Number(el.getAttribute('data-sr-act'));
                if (state.srDraft.rows[idx]) {
                    state.srDraft.rows[idx].action = el.value || 'ignoredTags';
                    state.srStatus = '변경한 규칙을 적용해 주세요.';
                }
                return;
            }
            if (el.getAttribute?.('data-sr-custom') !== null && state.srDraft) {
                const idx = Number(el.getAttribute('data-sr-custom'));
                const row = state.srDraft.rows[idx];
                if (row) {
                    row.custom = Boolean(el.checked);
                    if (row.custom && !row.open && row.value.trim()) {
                        try {
                            const tag = inferSourceTag(row.value);
                            row.open = `<${tag}>`;
                            row.close = `</${tag}>`;
                        } catch (_) {}
                    }
                    state.srStatus = '변경한 규칙을 적용해 주세요.';
                    requestRender();
                }
                return;
            }
            const extId = el.getAttribute?.('data-ext-bind');
            if (extId) {
                if (!state.extForms[extId]) state.extForms[extId] = {};
                state.extForms[extId][el.getAttribute('data-key')] = readInputValue(el);
            }
        };
        const onChange = async (ev) => {
            const el = ev.target;
            if (!el || !root?.contains?.(el)) return;
            if (el.getAttribute?.('data-file') === 'mem-import') {
                const file = el.files?.[0];
                if (!file) return;
                const mode = state.importMode === 'restore' ? 'restore' : 'migrate';
                state.importMode = 'migrate';
                try { el.value = ''; } catch (_) {}
                try {
                    const text = await file.text();
                    const r = await LongTermMemory.importBackup(text, mode, {});
                    const recCount = Number(r?.imported ?? r?.importedRecords ?? 0);
                    const epCount = Number(r?.importedEpisodes ?? 0);
                    const extCount = Number(r?.extensions?.restoredExtensions ?? 0);
                    const skipCount = Array.isArray(r?.extensions?.skipped) ? r.extensions.skipped.length : 0;
                    state.results.backup = {
                        ok: true,
                        text: `${mode === 'restore' ? '복원' : '이어받기'} 완료 · 턴 ${recCount}개${epCount ? ` · 에피소드 ${epCount}개` : ''}${extCount ? ` · 확장 ${extCount}개` : ''}${skipCount ? ` (미연결 확장 ${skipCount}개 건너뜀)` : ''}`
                    };
                    state.memStatus = null;
                    state.viewer = null;
                    void loadMemStatus(true);
                } catch (err) {
                    state.results.backup = { ok: false, text: `가져오기 실패 · ${err?.message || err}` };
                }
                requestRender();
                return;
            }
            if (el.getAttribute?.('data-file') === 'cfg-import') {
                const file = el.files?.[0];
                if (!file) return;
                try { el.value = ''; } catch (_) {}
                try {
                    const text = await file.text();
                    const r = await LongTermMemory.importGlobalBackup(text, {});
                    state.form = freshForm();
                    state.extForms = {};
                    const skipCount = Array.isArray(r?.skipped) ? r.skipped.length : 0;
                    state.results.globalBackup = {
                        ok: true,
                        text: `설정 복원 완료 · 확장 ${Number(r?.restoredExtensions || 0)}개${skipCount ? ` (미연결 ${skipCount}개는 설정만 저장)` : ''}`
                    };
                } catch (err) {
                    state.results.globalBackup = { ok: false, text: `복원 실패 · ${err?.message || err}` };
                }
                requestRender();
                return;
            }
            if (el.getAttribute?.('data-file') === 'rx-upload') {
                const file = el.files?.[0];
                if (!file) return;
                try { el.value = ''; } catch (_) {}
                try {
                    const parsed = JSON.parse(await file.text());
                    const rawList = Array.isArray(parsed) ? parsed : (parsed?.regex || parsed?.customScripts || parsed?.customscript || parsed?.data?.regex || []);
                    const r = await LongTermMemory.setChatRegex(rawList);
                    await loadRegexState(false);
                    toast(`정규식 ${Number(r?.count || 0)}건을 적용했습니다`, 'ok');
                } catch (err) {
                    toast(`정규식 파일 오류 · ${err?.message || err}`, 'bad');
                }
                requestRender();
                return;
            }
            if (el.getAttribute?.('data-rx')) {
                await LongTermMemory.toggleRegex(el.getAttribute('data-rx'));
                await loadRegexState(false);
                requestRender();
                return;
            }
            const act = el.getAttribute?.('data-action-change');
            if (act === 'toggle-master') {
                await ConfigStore.update({ masterEnabled: Boolean(el.checked) });
                state.form.masterEnabled = CORE_CONFIG.masterEnabled;
                toast(CORE_CONFIG.masterEnabled ? 'LIBRA를 켰습니다' : 'LIBRA를 껐습니다');
                requestRender();
                return;
            }
            if (act === 'toggle-book-dock') {
                await LibraBookDock.setEnabled(Boolean(el.checked));
                toast(Boolean(el.checked) ? '통합 책장 플로팅바를 켰습니다' : '통합 책장 플로팅바를 숨겼습니다');
                requestRender();
                return;
            }
            if (act === 'ext-toggle') {
                await ExtensionKernel.setEnabled(el.getAttribute('data-ext'), Boolean(el.checked));
                requestRender();
                return;
            }
            onInput(ev);
            if (el.getAttribute?.('data-rerender') === '1') requestRender();
        };
        const onScroll = (ev) => {
            const el = ev.target;
            if (!el || el.getAttribute?.('data-mem-scroll') !== '1') return;
            if (!(el.scrollHeight > 0)) return;
            if (el.scrollTop + el.clientHeight < el.scrollHeight - 80) return;
            const info = getFilteredViewerItems();
            if (info.items.length <= info.lim) return;
            state.memView.limit = info.lim + 60;
            const nextInfo = getFilteredViewerItems();
            const listEl = root?.querySelector?.('[data-mem-list="1"]');
            const countEl = root?.querySelector?.('[data-mem-count="1"]');
            if (countEl) countEl.textContent = formatViewerCount(nextInfo);
            if (listEl) listEl.innerHTML = renderMemoryViewerList(nextInfo);
            else requestRender();
        };
        const onKey = (ev) => {
            if (ev.key === 'Escape' && state.open && !doc()?.getElementById?.('libra-dialog')) close();
        };

        const mount = () => {
            const d = doc();
            if (!d?.body) return false;
            if (!d.getElementById(STYLE_ID)) {
                const style = d.createElement('style');
                style.id = STYLE_ID;
                style.textContent = LIBRA_GUI_CSS;
                (d.head || d.body).appendChild(style);
            }
            root = d.getElementById(ROOT_ID);
            if (!root) {
                root = d.createElement('div');
                root.id = ROOT_ID;
                root.setAttribute('role', 'dialog');
                root.setAttribute('aria-label', 'LIBRA World Manager');
                d.body.appendChild(root);
                root.addEventListener('click', onClick);
                root.addEventListener('input', onInput);
                root.addEventListener('change', onChange);
                root.addEventListener('scroll', onScroll, true);
                d.addEventListener('keydown', onKey, true);
            }
            return true;
        };

        const open = async (options = {}) => {
            if (libraMainUnloaded) return false;
            if (!mount()) return false;
            state.open = true;
            state.form = freshForm();
            state.extForms = {};
            state.results = {};
            if (!CORE_CONFIG.setup.completed && options?.page !== 'hub') {
                state.mode = 'wizard';
                const idx = WIZARD_STEPS.findIndex(s => s.id === CORE_CONFIG.setup.step);
                state.step = idx > 0 ? idx : 0;
            } else if (options?.page === 'wizard') {
                state.mode = 'wizard';
                state.step = 0;
            } else {
                state.mode = 'hub';
                if (options?.page && PAGES.some(p => p.id === options.page)) state.page = options.page;
            }
            if (!unsubKernel) unsubKernel = ExtensionKernel.subscribe(() => requestRender());
            if (!unsubLog) unsubLog = ActivityLog.subscribe(() => { if (state.page === 'home' && state.mode === 'hub') requestRender(); });
            state.memStatus = null;
            state.viewer = null;
            state.memSettingsOpen = Boolean(options?.memSettings);
            render();
            void loadMemStatus(true);
            try { await getLibraApiBridge()?.showContainer?.('fullscreen'); } catch (_) {}
            return true;
        };
        const close = (options = {}) => {
            state.open = false;
            try { unsubKernel?.(); } catch (_) {}
            try { unsubLog?.(); } catch (_) {}
            unsubKernel = null;
            unsubLog = null;
            const d = doc();
            if (root) {
                try { root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); root.removeEventListener('change', onChange); root.removeEventListener('scroll', onScroll, true); } catch (_) {}
                try { root.remove(); } catch (_) {}
                root = null;
            }
            try { d?.removeEventListener?.('keydown', onKey, true); } catch (_) {}
            if (options?.keepContainer !== true) {
                const appOpen = Boolean(d?.querySelector?.('.libra-ext-app-overlay'));
                if (!appOpen) {
                    try { void getLibraApiBridge()?.hideContainer?.(); } catch (_) {}
                }
            }
            return true;
        };

        return Object.freeze({
            open,
            close,
            isOpen: () => state.open,
            refresh: () => requestRender(),
            getState: () => ({ open: state.open, mode: state.mode, page: state.page, step: state.step, memSettingsOpen: state.memSettingsOpen }),
            _act: async (action, data = {}) => {
                const fn = ACTIONS[action];
                if (!fn) throw new Error(`unknown action ${action}`);
                await fn({ dataset: data, getAttribute: (k) => data[k] });
                render();
            },
            _root: () => root
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [DOCK] LibraBookDock — Unified Draggable Book Floating Bar + 3D Book-Page-Flip Launchpad
    //   Shared across LIBRA Core and all sub-plugins (`sdk.ui.registerDockButton`).
    //   Floating bar mounts on host `getRootDocument()` (SafeDocument-compatible);
    //   Launchpad opens as a double-page leather-bound book spread with 3D page-turn animations.
    // ══════════════════════════════════════════════════════════════
    const LibraBookDock = (() => {
        const BAR_ID = 'libra-book-dock-root';
        const BAR_ATTR = 'x-libra-book-dock';
        const BAR_STYLE_ID = 'libra-book-dock-style';
        const LAUNCHPAD_ID = 'libra-book-launchpad';
        const BAR_BASE_STYLE = "position:fixed;z-index:9940;display:flex;align-items:center;gap:4px;padding:4px 7px;border-radius:14px;background:#1c1410;border:1px solid rgba(217,178,106,.48);border-left:2px solid rgba(164,58,52,.78);box-shadow:0 4px 12px rgba(0,0,0,.38);color:#f3eadb;font:12.5px/1.2 'Pretendard','Noto Serif KR','Noto Sans KR',system-ui,sans-serif;user-select:none;max-width:calc(100vw - 16px);box-sizing:border-box;contain:layout style paint;";
        const BAR_MINI_STYLE = "position:fixed;z-index:9940;display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border-radius:999px;background:#1c1410;border:1px solid rgba(217,178,106,.58);box-shadow:0 4px 12px rgba(0,0,0,.42);color:#f3eadb;font:15px/1 'Pretendard','Noto Sans KR',system-ui,sans-serif;user-select:none;box-sizing:border-box;contain:layout style paint;";
        const MINI_BTN_STYLE = 'appearance:none;width:100%;height:100%;padding:0;margin:0;border:0;border-radius:999px;background:transparent;color:#f3eadb;display:flex;align-items:center;justify-content:center;font-size:15px;line-height:1;cursor:pointer;touch-action:none;user-select:none;';
        const GRIP_STYLE = 'cursor:grab;padding:4px 5px;color:#b89e72;font-size:12px;letter-spacing:-1px;border-radius:8px;touch-action:none;user-select:none;display:inline-flex;align-items:center;';
        const SPINE_STYLE = 'width:1px;height:18px;background:rgba(217,178,106,.24);margin:0 1px;flex:none;';
        const BTN_BASE_STYLE = 'appearance:none;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:9px;border:1px solid rgba(217,178,106,.26);background:rgba(255,244,224,.06);color:#f3eadb;font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;line-height:1.2;';
        const BTN_PRIMARY_STYLE = 'appearance:none;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:9px;border:1px solid transparent;background:linear-gradient(135deg,#c99f54,#a87c35);color:#171008;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;line-height:1.2;';
        const BTN_ACTIVE_STYLE = 'appearance:none;display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:9px;border:1px solid #f472b6;background:rgba(244,114,182,.2);color:#ffd9ec;font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;line-height:1.2;box-shadow:0 0 0 1px rgba(244,114,182,.32);';
        const FOLD_STYLE = 'appearance:none;padding:4px 6px;border:0;border-radius:7px;background:transparent;color:#b89e72;cursor:pointer;font-size:12px;line-height:1.2;';
        const BAR_HOST_CSS = `
#${BAR_ID},[${BAR_ATTR}="root"]{${BAR_BASE_STYLE}}
#${BAR_ID} *,[${BAR_ATTR}="root"] *{box-sizing:border-box}
#${BAR_ID} .lb-dock-grip,[${BAR_ATTR}="root"] .lb-dock-grip{${GRIP_STYLE}}
#${BAR_ID} .lb-dock-grip:hover,[${BAR_ATTR}="root"] .lb-dock-grip:hover{background:rgba(217,178,106,.12);color:#e8cf9d}
#${BAR_ID} .lb-dock-mini,[${BAR_ATTR}="root"] .lb-dock-mini{${MINI_BTN_STYLE}}
#${BAR_ID} .lb-dock-mini:hover,[${BAR_ATTR}="root"] .lb-dock-mini:hover{background:rgba(217,178,106,.16)}
#${BAR_ID} .lb-dock-spine,[${BAR_ATTR}="root"] .lb-dock-spine{${SPINE_STYLE}}
#${BAR_ID} .lb-dock-btn,[${BAR_ATTR}="root"] .lb-dock-btn{${BTN_BASE_STYLE}transition:background .12s,border-color .12s}
#${BAR_ID} .lb-dock-btn:hover,[${BAR_ATTR}="root"] .lb-dock-btn:hover{background:rgba(217,178,106,.18);border-color:rgba(217,178,106,.56)}
#${BAR_ID} .lb-dock-btn.is-primary,[${BAR_ATTR}="root"] .lb-dock-btn.is-primary{${BTN_PRIMARY_STYLE}}
#${BAR_ID} .lb-dock-btn.is-active,[${BAR_ATTR}="root"] .lb-dock-btn.is-active{${BTN_ACTIVE_STYLE}}
#${BAR_ID} .lb-dock-badge,[${BAR_ATTR}="root"] .lb-dock-badge{font-size:10.5px;padding:1px 5px;border-radius:999px;background:rgba(0,0,0,.35);color:#f3d28e;margin-left:1px}
#${BAR_ID} .lb-dock-fold,[${BAR_ATTR}="root"] .lb-dock-fold{${FOLD_STYLE}}
#${BAR_ID} .lb-dock-fold:hover,[${BAR_ATTR}="root"] .lb-dock-fold:hover{color:#f3eadb;background:rgba(255,255,255,.08)}
@media (prefers-reduced-motion:reduce){#${BAR_ID} .lb-dock-btn,[${BAR_ATTR}="root"] .lb-dock-btn{transition:none}}
`;
        const LAUNCHPAD_CSS = `
#${LAUNCHPAD_ID}{position:fixed;inset:0;z-index:10035;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(10,8,6,.84);perspective:1800px;font:13.5px/1.5 'Pretendard','Noto Sans KR',system-ui,sans-serif}
#${LAUNCHPAD_ID} *{box-sizing:border-box}
#${LAUNCHPAD_ID} .lb-book-cover{position:relative;width:min(960px,100%);max-height:90vh;padding:12px 14px 14px;border-radius:20px;background:linear-gradient(145deg,#352419,#1e140e);border:2px solid #8c6b39;box-shadow:0 14px 34px rgba(0,0,0,.55),inset 0 0 0 1px rgba(243,210,142,.22);transform-origin:center center;backface-visibility:hidden;animation:lbBookOpen .34s cubic-bezier(.22,.9,.3,1)}
#${LAUNCHPAD_ID} .lb-book-ribbon{position:absolute;top:-4px;right:46px;width:20px;height:44px;background:linear-gradient(180deg,#a82b33,#791920);clip-path:polygon(0 0,100% 0,100% 100%,50% 78%,0 100%);box-shadow:0 4px 10px rgba(0,0,0,.4)}
#${LAUNCHPAD_ID} .lb-book-hdr{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 6px 10px;color:#f4e6cb}
#${LAUNCHPAD_ID} .lb-book-title{font-family:'Noto Serif KR',Georgia,serif;font-size:16px;font-weight:700;letter-spacing:.2px;display:flex;align-items:center;gap:8px}
#${LAUNCHPAD_ID} .lb-book-sub{font-size:12px;color:#c9b694}
#${LAUNCHPAD_ID} .lb-book-spread{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:0;border-radius:12px;overflow:hidden;background:linear-gradient(90deg,#f5eedc 0%,#efe4cb 48.2%,#c9b796 50%,#efe4cb 51.8%,#f5eedc 100%);color:#2b2118;border:1px solid #b59d74;box-shadow:inset 0 2px 10px rgba(61,44,24,.16);transform-style:preserve-3d}
#${LAUNCHPAD_ID} .lb-book-page{position:relative;padding:18px 20px;min-height:380px;max-height:62vh;overflow:auto;display:flex;flex-direction:column;gap:10px}
#${LAUNCHPAD_ID} .lb-book-page.is-left{box-shadow:inset -16px 0 26px -18px rgba(48,32,14,.32)}
#${LAUNCHPAD_ID} .lb-book-page.is-right{box-shadow:inset 16px 0 26px -18px rgba(48,32,14,.32)}
#${LAUNCHPAD_ID} .lb-book-leaf{pointer-events:none;position:absolute;top:0;bottom:0;left:50%;width:50%;transform-origin:left center;background:linear-gradient(90deg,rgba(218,200,164,.96),#f5eedc 60%);box-shadow:-6px 0 16px rgba(0,0,0,.2);backface-visibility:hidden;will-change:transform,opacity;z-index:5}
#${LAUNCHPAD_ID} .lb-book-leaf.is-next{animation:lbBookFlipNext .42s cubic-bezier(.42,.08,.22,1) forwards}
#${LAUNCHPAD_ID} .lb-book-leaf.is-prev{animation:lbBookFlipPrev .42s cubic-bezier(.42,.08,.22,1) forwards}
#${LAUNCHPAD_ID} .lb-book-folio{display:flex;align-items:center;justify-content:space-between;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7a6242;border-bottom:1px solid rgba(139,109,68,.28);padding-bottom:6px;margin-bottom:4px}
#${LAUNCHPAD_ID} .lb-book-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#${LAUNCHPAD_ID} .lb-book-tile{position:relative;display:flex;align-items:flex-start;gap:9px;padding:10px 10px;border-radius:10px;background:rgba(255,252,244,.78);border:1px solid rgba(145,113,70,.32);cursor:pointer;text-align:left;transition:transform .14s,border-color .14s,box-shadow .14s;color:#2b2118}
#${LAUNCHPAD_ID} .lb-book-tile:hover{transform:translateY(-1px);border-color:#a57632;box-shadow:0 5px 14px rgba(84,56,21,.15)}
#${LAUNCHPAD_ID} .lb-book-tile.is-active{border-color:#be185d;background:#fff4f8}
#${LAUNCHPAD_ID} .lb-book-ico{width:32px;height:32px;flex:none;border-radius:8px;display:grid;place-items:center;font-size:17px;background:rgba(176,133,67,.14);border:1px solid rgba(176,133,67,.28)}
#${LAUNCHPAD_ID} .lb-book-tname{font-weight:700;font-size:12.5px;line-height:1.25;padding-right:18px}
#${LAUNCHPAD_ID} .lb-book-tdesc{font-size:11px;color:#6f5c44;margin-top:2px}
#${LAUNCHPAD_ID} .lb-book-pin{position:absolute;top:6px;right:6px;appearance:none;border:1px solid transparent;border-radius:6px;background:transparent;padding:2px 4px;font-size:11px;cursor:pointer;opacity:.45}
#${LAUNCHPAD_ID} .lb-book-pin:hover,#${LAUNCHPAD_ID} .lb-book-pin.is-pinned{opacity:1;background:rgba(201,159,84,.2);border-color:rgba(165,118,50,.4)}
#${LAUNCHPAD_ID} .lb-book-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 4px 0;color:#e7d9bf;font-size:12px}
#${LAUNCHPAD_ID} .lb-book-ctrl{appearance:none;padding:6px 12px;border-radius:9px;border:1px solid rgba(217,178,106,.38);background:rgba(255,244,224,.08);color:#f4e6cb;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
#${LAUNCHPAD_ID} .lb-book-ctrl:hover:not(:disabled){background:rgba(217,178,106,.22)}
#${LAUNCHPAD_ID} .lb-book-ctrl:disabled{opacity:.38;cursor:not-allowed}
@keyframes lbBookOpen{from{opacity:0;transform:rotateY(-28deg) scale(.94)}to{opacity:1;transform:rotateY(0deg) scale(1)}}
@keyframes lbBookFlipNext{0%{transform:rotateY(0deg);opacity:.95}50%{transform:rotateY(-92deg);opacity:1}100%{transform:rotateY(-180deg);opacity:0}}
@keyframes lbBookFlipPrev{0%{transform:rotateY(-180deg);opacity:.95}50%{transform:rotateY(-88deg);opacity:1}100%{transform:rotateY(0deg);opacity:0}}
@media (max-width:760px){#${LAUNCHPAD_ID} .lb-book-spread{grid-template-columns:1fr}#${LAUNCHPAD_ID} .lb-book-grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){#${LAUNCHPAD_ID} .lb-book-cover,#${LAUNCHPAD_ID} .lb-book-leaf{animation:none !important}}
`;

        const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
        let prefs = { enabled: true, pos: null, minimized: false, pinnedKeys: [] };
        let prefsLoaded = false;
        let rootDoc = null;
        let styleElRef = null;
        let barEl = null;
        let activeDragListeners = [];
        let lastBarSig = '';
        let lastDragEndAt = 0;
        let dragState = null;
        let launchpadEl = null;
        let launchpadKeyHandler = null;
        let launchpadSpread = 0;
        let launchpadFlipDir = '';
        let unsubKernel = null;
        let refreshTimer = null;
        let bootRetryTimer = null;
        let bootRetryCount = 0;
        let syncSeq = 0;
        let destroyed = false;

        const ensureHostDoc = async () => {
            if (rootDoc && typeof rootDoc.createElement === 'function') return rootDoc;
            const api = getLibraApiBridge();
            try {
                const d = api?.getRootDocument ? await Promise.resolve(api.getRootDocument()) : null;
                rootDoc = (d && typeof d.createElement === 'function') ? d : null;
            } catch (err) {
                console.warn('[LIBRA] BookDock getRootDocument failed:', err?.message || err);
                rootDoc = null;
            }
            return rootDoc;
        };
        const pluginDoc = () => getRootDoc();
        const safeSetAttr = async (el, name, val) => {
            if (!el || typeof el.setAttribute !== 'function') return;
            try { await Promise.resolve(el.setAttribute(name, String(val ?? ''))); } catch (_) {}
        };
        const setText = async (el, txt) => {
            if (!el) return;
            const s = String(txt ?? '');
            if (typeof el.setTextContent === 'function') await Promise.resolve(el.setTextContent(s)).catch(() => {});
            else el.textContent = s;
        };
        const setStyleAttr = async (el, css) => {
            if (!el) return;
            const s = String(css ?? '');
            if (typeof el.setStyleAttribute === 'function') await Promise.resolve(el.setStyleAttribute(s)).catch(() => {});
            else await safeSetAttr(el, 'style', s);
        };
        const setStyleProp = async (el, prop, val) => {
            if (!el) return;
            if (typeof el.setStyle === 'function') await Promise.resolve(el.setStyle(prop, val)).catch(() => {});
            else if (el.style) el.style[prop] = val;
        };
        const getRect = async (el) => {
            if (!el) return prefs.pos ? { left: prefs.pos.x, top: prefs.pos.y } : { left: 18, top: 14 };
            if (typeof el.getBoundingClientRect === 'function') {
                const r = await Promise.resolve(el.getBoundingClientRect()).catch(() => null);
                if (r && Number.isFinite(Number(r.left)) && Number.isFinite(Number(r.top))) return r;
            }
            return prefs.pos ? { left: prefs.pos.x, top: prefs.pos.y } : { left: 18, top: 14 };
        };
        const safeGetById = (d, id) => Promise.resolve(d?.getElementById?.(id)).catch(() => null);
        const safeQuery = (d, sel) => Promise.resolve(d?.querySelector?.(sel)).catch(() => null);

        const loadPrefs = async () => {
            if (prefsLoaded) return prefs;
            prefsLoaded = true;
            const saved = await readStorageJson(BOOK_DOCK_STORAGE_KEY).catch(() => null);
            if (saved && typeof saved === 'object') {
                prefs = {
                    enabled: saved.enabled !== false,
                    pos: (saved.pos && Number.isFinite(Number(saved.pos.x)) && Number.isFinite(Number(saved.pos.y)))
                        ? { x: Math.max(8, Number(saved.pos.x)), y: Math.max(8, Number(saved.pos.y)) }
                        : null,
                    minimized: Boolean(saved.minimized),
                    pinnedKeys: Array.isArray(saved.pinnedKeys) ? saved.pinnedKeys.map(String).filter(Boolean).slice(0, 8) : []
                };
            }
            return prefs;
        };
        const savePrefs = async () => {
            await writeStorageJson(BOOK_DOCK_STORAGE_KEY, prefs).catch(() => false);
        };

        const resolveBarActions = () => {
            const all = ExtensionKernel.listDockButtons();
            const byKey = new Map(all.map(b => [b.key, b]));
            const chosen = [];
            const seen = new Set();
            for (const pk of prefs.pinnedKeys) {
                const hit = byKey.get(pk);
                if (hit && !seen.has(hit.key)) { chosen.push(hit); seen.add(hit.key); }
            }
            for (const btn of all) {
                if ((btn.placement === 'bar' || btn.placement === 'both') && !seen.has(btn.key)) {
                    chosen.push(btn);
                    seen.add(btn.key);
                }
            }
            return chosen.slice(0, 3);
        };

        const runDockItem = async (extId, buttonId) => {
            try {
                const res = await ExtensionKernel.invokeDockButton(extId, buttonId, {});
                if (res && res.openApp) await ExtensionKernel.openUiApp(res.openApp, {});
                return res;
            } catch (err) {
                ActivityLog.fail(`플로팅바 실행 실패: ${err?.message || err}`);
                return { ok: false, error: String(err?.message || err) };
            }
        };

        const computeBarSignature = (barButtons) => JSON.stringify({
            enabled: prefs.enabled,
            minimized: prefs.minimized,
            pos: prefs.pos ? `${prefs.pos.x},${prefs.pos.y}` : 'default',
            btns: (barButtons || []).map(b => [
                b.key,
                b.icon || '',
                b.shortLabel || b.label || '',
                b.badge || '',
                b.active ? 1 : 0,
                b.title || ''
            ])
        });

        const buildBarStyleString = (pos, dragPrimed = false, minimized = prefs.minimized) => {
            const base = minimized ? BAR_MINI_STYLE : BAR_BASE_STYLE;
            const posCss = pos
                ? `left:0;top:0;right:auto;bottom:auto;transform:translate3d(${pos.x}px,${pos.y}px,0);`
                : 'right:18px;bottom:86px;';
            const hint = dragPrimed ? 'will-change:transform;transition:transform 48ms linear;' : '';
            return `${base}${hint}${posCss}`;
        };

        const scheduleDragFrame = (cb) => {
            if (typeof requestAnimationFrame === 'function') return { kind: 'raf', id: requestAnimationFrame(cb) };
            return { kind: 'to', id: setTimeout(cb, 0) };
        };
        const cancelDragFrame = (handle) => {
            if (!handle) return;
            if (handle.kind === 'raf' && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle.id);
            else clearTimeout(handle.id);
        };

        const detachDragListeners = async () => {
            const list = activeDragListeners.splice(0);
            for (const entry of list) {
                const { doc, type, fn, token } = entry;
                if (typeof doc?.removeEventListener !== 'function') continue;
                try { await Promise.resolve(doc.removeEventListener(type, token ?? fn)); } catch (_) {}
            }
        };

        const queueDragFrame = (st) => {
            if (!st || !st.ready || st.sending || st.frameHandle) return;
            st.frameHandle = scheduleDragFrame(() => { void pumpDragFrame(st); });
        };

        const pumpDragFrame = async (st) => {
            if (!st) return;
            st.frameHandle = null;
            if (dragState !== st || !st.ready || st.sending || st.pendingX === null || st.pendingY === null) return;
            const tx = st.pendingX;
            const ty = st.pendingY;
            st.pendingX = null;
            st.pendingY = null;
            if (st.primed && tx === st.sentX && ty === st.sentY) return;
            st.sending = true;
            st.sentX = tx;
            st.sentY = ty;
            try {
                if (!st.primed) {
                    st.primed = true;
                    await setStyleAttr(st.el, buildBarStyleString({ x: tx, y: ty }, true, prefs.minimized));
                } else {
                    await setStyleProp(st.el, 'transform', `translate3d(${tx}px,${ty}px,0)`);
                }
            } finally {
                st.sending = false;
                if (dragState === st && st.pendingX !== null && st.pendingY !== null) {
                    queueDragFrame(st);
                }
            }
        };

        const applyDragPoint = (st, cx, cy) => {
            const dx = cx - st.startX;
            const dy = cy - st.startY;
            if (!st.moved && Math.hypot(dx, dy) > 4) st.moved = true;
            if (!st.moved) return;
            const nx = Math.max(8, Math.round(st.origX + dx));
            const ny = Math.max(8, Math.round(st.origY + dy));
            st.lastX = nx;
            st.lastY = ny;
            st.pendingX = nx;
            st.pendingY = ny;
            queueDragFrame(st);
        };

        const attachDragListeners = async (doc) => {
            await detachDragListeners();
            if (!doc || typeof doc.addEventListener !== 'function') return;
            const onMove = (ev) => {
                const st = dragState;
                if (!st || !st.el) return;
                const cx = Number(ev?.clientX || 0);
                const cy = Number(ev?.clientY || 0);
                if (!st.ready) {
                    st.pendingClientX = cx;
                    st.pendingClientY = cy;
                    return;
                }
                applyDragPoint(st, cx, cy);
            };
            const finishDrag = async () => {
                const st = dragState;
                dragState = null;
                if (st?.frameHandle) {
                    cancelDragFrame(st.frameHandle);
                    st.frameHandle = null;
                }
                await detachDragListeners();
                if (!st) return;
                if (st.moved && typeof st.lastX === 'number' && typeof st.lastY === 'number') {
                    lastDragEndAt = Date.now();
                    await setStyleAttr(st.el, buildBarStyleString({ x: st.lastX, y: st.lastY }, false, prefs.minimized));
                    prefs.pos = { x: st.lastX, y: st.lastY };
                    lastBarSig = computeBarSignature(prefs.minimized ? [] : resolveBarActions());
                    await savePrefs();
                } else if (st.primed && st.el) {
                    await setStyleAttr(st.el, buildBarStyleString(prefs.pos, false, prefs.minimized));
                }
            };
            await Promise.all([
                ['pointermove', onMove],
                ['pointerup', finishDrag],
                ['pointercancel', finishDrag]
            ].map(async ([type, fn]) => {
                try {
                    const token = await Promise.resolve(doc.addEventListener(type, fn));
                    activeDragListeners.push({ doc, type, fn, token });
                } catch (_) {}
            }));
        };

        const startBarDrag = async (doc, bar, ev) => {
            const hasSavedPos = Boolean(prefs.pos);
            const st = {
                el: bar,
                startX: Number(ev?.clientX || 0),
                startY: Number(ev?.clientY || 0),
                origX: hasSavedPos ? Number(prefs.pos.x) : 18,
                origY: hasSavedPos ? Number(prefs.pos.y) : 14,
                ready: hasSavedPos,
                moved: false,
                primed: false,
                sending: false,
                frameHandle: null,
                sentX: null,
                sentY: null,
                pendingX: null,
                pendingY: null,
                pendingClientX: null,
                pendingClientY: null,
                lastX: null,
                lastY: null
            };
            dragState = st;
            if (hasSavedPos) {
                await attachDragListeners(doc);
                return;
            }
            const [, rect] = await Promise.all([attachDragListeners(doc), getRect(bar)]);
            if (dragState !== st) return;
            st.origX = Number(rect.left || 18);
            st.origY = Number(rect.top || 14);
            st.ready = true;
            if (st.pendingClientX !== null && st.pendingClientY !== null) {
                const px = st.pendingClientX;
                const py = st.pendingClientY;
                st.pendingClientX = null;
                st.pendingClientY = null;
                applyDragPoint(st, px, py);
            }
        };

        const removeHostStyleAndBar = async () => {
            dragState = null;
            await detachDragListeners();
            lastBarSig = '';
            const doc = rootDoc || await ensureHostDoc().catch(() => null);
            if (!doc) { barEl = null; styleElRef = null; return; }
            try {
                const oldBar = (await safeQuery(doc, `[${BAR_ATTR}="root"]`)) || (await safeGetById(doc, BAR_ID)) || barEl;
                if (oldBar) await Promise.resolve(oldBar.remove?.()).catch(() => {});
            } catch (_) {}
            try {
                const oldSt = (await safeQuery(doc, `style[${BAR_ATTR}="css"]`)) || (await safeGetById(doc, BAR_STYLE_ID)) || styleElRef;
                if (oldSt) await Promise.resolve(oldSt.remove?.()).catch(() => {});
            } catch (_) {}
            barEl = null;
            styleElRef = null;
        };

        const syncBar = async (options = {}) => {
            const mySeq = ++syncSeq;
            if (destroyed || libraMainUnloaded) return false;
            await loadPrefs();
            const doc = await ensureHostDoc();
            if (!doc || typeof doc.createElement !== 'function') return false;
            if (mySeq !== syncSeq || destroyed || libraMainUnloaded) return false;
            if (!prefs.enabled) {
                await removeHostStyleAndBar();
                return false;
            }
            const barButtons = prefs.minimized ? [] : resolveBarActions();
            const sig = computeBarSignature(barButtons);
            if (!options?.force && barEl && lastBarSig === sig) {
                const alive = barEl.isConnected === true || Boolean(await safeQuery(doc, `[${BAR_ATTR}="root"]`));
                if (alive) return true;
            }

            let styleEl = (await safeQuery(doc, `style[${BAR_ATTR}="css"]`)) || (await safeGetById(doc, BAR_STYLE_ID)) || styleElRef;
            if (!styleEl) {
                styleEl = await Promise.resolve(doc.createElement('style')).catch(() => null);
                if (styleEl) {
                    await Promise.all([
                        safeSetAttr(styleEl, BAR_ATTR, 'css'),
                        safeSetAttr(styleEl, 'id', BAR_STYLE_ID),
                        setText(styleEl, BAR_HOST_CSS)
                    ]);
                    const head = (await safeQuery(doc, 'head')) || doc.head || (await safeQuery(doc, 'body')) || doc.body || doc;
                    if (head?.appendChild) await Promise.resolve(head.appendChild(styleEl)).catch(() => {});
                    styleElRef = styleEl;
                }
            }

            const existing = (await safeQuery(doc, `[${BAR_ATTR}="root"]`)) || (await safeGetById(doc, BAR_ID)) || barEl;
            if (existing) await Promise.resolve(existing.remove?.()).catch(() => {});

            const bar = await Promise.resolve(doc.createElement('div')).catch(() => null);
            if (!bar) return false;
            await Promise.all([
                safeSetAttr(bar, BAR_ATTR, 'root'),
                safeSetAttr(bar, 'id', BAR_ID),
                setStyleAttr(bar, buildBarStyleString(prefs.pos, false, prefs.minimized))
            ]);

            const mkBtn = async (labelHtml, cls, inlineCss, title, onClick, extraAttrs) => {
                const b = await Promise.resolve(doc.createElement('button')).catch(() => null);
                if (!b) return null;
                const ops = [
                    safeSetAttr(b, 'type', 'button'),
                    safeSetAttr(b, 'class', cls),
                    setStyleAttr(b, inlineCss || BTN_BASE_STYLE),
                    setText(b, labelHtml)
                ];
                if (title) ops.push(safeSetAttr(b, 'title', title));
                if (Array.isArray(extraAttrs)) {
                    for (const [ak, av] of extraAttrs) ops.push(safeSetAttr(b, ak, av));
                }
                if (typeof b.addEventListener === 'function') {
                    ops.push(Promise.resolve(b.addEventListener('click', () => { void onClick(); })).catch(() => {}));
                }
                await Promise.all(ops);
                await Promise.resolve(bar.appendChild?.(b)).catch(() => {});
                return b;
            };

            if (prefs.minimized) {
                const mini = await mkBtn(
                    '📖',
                    'lb-dock-mini',
                    MINI_BTN_STYLE,
                    'LIBRA 플로팅바 펼치기 (끌어서 이동)',
                    async () => {
                        if (Date.now() - lastDragEndAt < 250) return;
                        prefs.minimized = false;
                        await Promise.all([syncBar(), savePrefs()]);
                    },
                    [[BAR_ATTR, 'mini']]
                );
                if (mini && typeof mini.addEventListener === 'function') {
                    await Promise.resolve(mini.addEventListener('pointerdown', (ev) => {
                        void startBarDrag(doc, bar, ev);
                    })).catch(() => {});
                }
            } else {
                const grip = await Promise.resolve(doc.createElement('span')).catch(() => null);
                if (grip) {
                    const gripOps = [
                        safeSetAttr(grip, 'class', 'lb-dock-grip'),
                        safeSetAttr(grip, 'title', '끌어서 플로팅바 이동'),
                        setStyleAttr(grip, GRIP_STYLE),
                        setText(grip, '⋮⋮')
                    ];
                    if (typeof grip.addEventListener === 'function') {
                        gripOps.push(Promise.resolve(grip.addEventListener('pointerdown', (ev) => {
                            void startBarDrag(doc, bar, ev);
                        })).catch(() => {}));
                    }
                    await Promise.all(gripOps);
                    await Promise.resolve(bar.appendChild?.(grip)).catch(() => {});
                }

                await mkBtn('📖 책장', 'lb-dock-btn is-primary', BTN_PRIMARY_STYLE, '책장 런치패드 펼치기', () => openLaunchpad());

                const spine = await Promise.resolve(doc.createElement('span')).catch(() => null);
                if (spine) {
                    await Promise.all([
                        safeSetAttr(spine, 'class', 'lb-dock-spine'),
                        setStyleAttr(spine, SPINE_STYLE)
                    ]);
                    await Promise.resolve(bar.appendChild?.(spine)).catch(() => {});
                }

                await mkBtn('⚖️', 'lb-dock-btn', BTN_BASE_STYLE, 'LIBRA 허브 열기', () => LibraGUI.open({}));

                for (const item of barButtons) {
                    const text = `${item.icon || '🧩'} ${item.shortLabel || item.label}${item.badge ? ` (${item.badge})` : ''}`;
                    const cls = `lb-dock-btn${item.active ? ' is-active' : ''}`;
                    await mkBtn(
                        text,
                        cls,
                        item.active ? BTN_ACTIVE_STYLE : BTN_BASE_STYLE,
                        `${item.extName}: ${item.title || item.label}`,
                        () => runDockItem(item.extId, item.id),
                        [
                            ['x-dock-ext', item.extId],
                            ['x-dock-id', item.id],
                            ['data-dock-ext', item.extId],
                            ['data-dock-id', item.id]
                        ]
                    );
                }

                await mkBtn('−', 'lb-dock-fold', FOLD_STYLE, '최소화 (작은 아이콘으로 접기)', async () => {
                    prefs.minimized = true;
                    await Promise.all([syncBar(), savePrefs()]);
                });
            }

            if (mySeq !== syncSeq || destroyed || libraMainUnloaded) {
                await Promise.resolve(bar.remove?.()).catch(() => {});
                return false;
            }
            const body = (await safeQuery(doc, 'body')) || doc.body || doc;
            if (!body?.appendChild) return false;
            await Promise.resolve(body.appendChild(bar)).catch(() => {});
            barEl = bar;
            lastBarSig = sig;
            return true;
        };

        const buildLaunchpadPages = () => {
            const allDock = ExtensionKernel.listDockButtons();
            const apps = ExtensionKernel.listUiAppsSync();
            const appById = new Map(apps.map(a => [a.extensionId, a]));
            const catalogItems = Installer.listCatalog ? [] : [];
            void catalogItems;
            const CORE_IDS = new Set(['libra.entity.core', 'libra.story.author', 'libra.world.core']);
            const CORE_CARDS = [
                { id: 'libra.entity.core', pluginName: 'libra_entity_core', icon: '👥', name: 'Entity Core', desc: '인물 연속성 · 관계 · 6대 판독' },
                { id: 'libra.story.author', pluginName: 'libra_story_author_core', icon: '✍️', name: 'Story Author', desc: '서사 작가 · 감독 · 갈등 · 떡밥' },
                { id: 'libra.world.core', pluginName: 'libra_world_core', icon: '🌍', name: 'World Core', desc: '지역 · 세계 규칙 · 세력 · 기한' }
            ];

            const tileHtml = (t) => {
                const pinBtn = t.pinKey
                    ? `<button type="button" class="lb-book-pin${t.pinned ? ' is-pinned' : ''}" data-book-pin="${escapeHtml(t.pinKey)}" title="${t.pinned ? '플로팅바에서 고정 해제' : '플로팅바에 고정'}">📌</button>`
                    : '';
                const attrs = t.kind === 'dock'
                    ? `data-book-act="dock" data-ext="${escapeHtml(t.extId)}" data-btn="${escapeHtml(t.btnId)}"`
                    : t.kind === 'app'
                        ? `data-book-act="app" data-ext="${escapeHtml(t.extId)}"`
                        : `data-book-act="core" data-act="${escapeHtml(t.coreAct)}" data-arg="${escapeHtml(t.coreArg || '')}"`;
                return `<div class="lb-book-tile${t.active ? ' is-active' : ''}" ${attrs} role="button" tabindex="0">
                    ${pinBtn}
                    <div class="lb-book-ico">${escapeHtml(t.icon || '🧩')}</div>
                    <div style="min-width:0;flex:1">
                        <div class="lb-book-tname">${escapeHtml(t.title)}</div>
                        <div class="lb-book-tdesc">${escapeHtml(t.subtitle || '')}</div>
                    </div>
                </div>`;
            };

            const pinnedSet = new Set(prefs.pinnedKeys);
            const leftPageZero = `
                <div class="lb-book-folio"><span>LIBRA 서재</span><span>I</span></div>
                <div class="lb-book-grid">
                    ${tileHtml({ kind: 'core', coreAct: 'hub', coreArg: 'home', icon: '⚖️', title: 'LIBRA 허브', subtitle: '홈 · 연결 · 설정 열기' })}
                    ${tileHtml({ kind: 'core', coreAct: 'hub', coreArg: 'memory', icon: '❖', title: '장기기억 뷰어', subtitle: '턴 요약 · 에피소드 · 백업' })}
                    ${tileHtml({ kind: 'core', coreAct: 'sync', icon: '↻', title: '지금 기억 동기화', subtitle: 'L0/L1 최신화 즉시 실행' })}
                    ${tileHtml({ kind: 'core', coreAct: 'reset-pos', icon: '📍', title: '바 위치 초기화', subtitle: '플로팅바를 기본 위치로' })}
                </div>
                <div class="lb-book-folio" style="margin-top:8px"><span>3대 확장 코어</span><span>권장</span></div>
                <div class="lb-book-grid">
                    ${CORE_CARDS.map((c) => {
                        const liveApp = appById.get(c.id);
                        return liveApp
                            ? tileHtml({ kind: 'app', extId: c.id, icon: c.icon, title: c.name, subtitle: `${c.desc} · 열기` })
                            : tileHtml({ kind: 'core', coreAct: 'hub', coreArg: 'extensions', icon: c.icon, title: c.name, subtitle: '미설치 · 확장 탭에서 설치' });
                    }).join('')}
                </div>`;

            const rightTiles = [];
            for (const btn of allDock) {
                rightTiles.push({
                    kind: 'dock',
                    extId: btn.extId,
                    btnId: btn.id,
                    icon: btn.icon,
                    title: btn.label + (btn.badge ? ` (${btn.badge})` : ''),
                    subtitle: `${btn.extName}${btn.category ? ` · ${btn.category}` : ''}`,
                    active: btn.active,
                    pinKey: btn.key,
                    pinned: pinnedSet.has(btn.key) || btn.placement === 'bar' || btn.placement === 'both'
                });
            }
            for (const app of apps) {
                if (CORE_IDS.has(app.extensionId)) continue;
                const alreadyDock = allDock.some(d => d.extId === app.extensionId && (d.id === 'open' || d.id === 'open-studio' || d.id === 'open-theme'));
                if (!alreadyDock) {
                    rightTiles.push({
                        kind: 'app',
                        extId: app.extensionId,
                        icon: app.icon,
                        title: app.title,
                        subtitle: app.subtitle || '전용 화면 열기'
                    });
                }
            }

            const PER_PAGE = 6;
            const spreads = [];
            const firstRight = rightTiles.slice(0, PER_PAGE);
            spreads.push({
                left: leftPageZero,
                right: `<div class="lb-book-folio"><span>퀵 액션 · 서브 플러그인</span><span>II</span></div>
                    ${firstRight.length ? `<div class="lb-book-grid">${firstRight.map(tileHtml).join('')}</div>` : '<div class="lb-book-tdesc" style="padding:18px 4px">연결된 서브 플러그인 퀵 액션이 없습니다. 확장 탭에서 플러그인을 설치하면 여기에 책장 카드로 표시됩니다.</div>'}`
            });

            let offset = PER_PAGE;
            let pageNum = 2;
            while (offset < rightTiles.length) {
                const lChunk = rightTiles.slice(offset, offset + PER_PAGE);
                const rChunk = rightTiles.slice(offset + PER_PAGE, offset + PER_PAGE * 2);
                const lRoman = ROMAN[pageNum] || String(pageNum + 1);
                const rRoman = ROMAN[pageNum + 1] || String(pageNum + 2);
                spreads.push({
                    left: `<div class="lb-book-folio"><span>서브 플러그인</span><span>${lRoman}</span></div><div class="lb-book-grid">${lChunk.map(tileHtml).join('')}</div>`,
                    right: rChunk.length
                        ? `<div class="lb-book-folio"><span>서브 플러그인</span><span>${rRoman}</span></div><div class="lb-book-grid">${rChunk.map(tileHtml).join('')}</div>`
                        : `<div class="lb-book-folio"><span>메모</span><span>${rRoman}</span></div><div class="lb-book-tdesc" style="padding:14px 4px">마지막 장입니다. 각 카드의 📌 아이콘을 누르면 플로팅바에 직접 고정할 수 있습니다.</div>`
                });
                offset += PER_PAGE * 2;
                pageNum += 2;
            }
            return spreads;
        };

        const renderLaunchpad = () => {
            if (!launchpadEl) return;
            const spreads = buildLaunchpadPages();
            if (launchpadSpread >= spreads.length) launchpadSpread = Math.max(0, spreads.length - 1);
            const cur = spreads[launchpadSpread] || spreads[0];
            const leafHtml = launchpadFlipDir ? `<div class="lb-book-leaf is-${launchpadFlipDir}"></div>` : '';
            launchpadEl.innerHTML = `
                <style>${LAUNCHPAD_CSS}</style>
                <div class="lb-book-cover" role="dialog" aria-modal="true" aria-label="LIBRA 책장 런치패드">
                    <div class="lb-book-ribbon" aria-hidden="true"></div>
                    <div class="lb-book-hdr">
                        <div class="lb-book-title">📖 LIBRA 책장 런치패드 <span class="lb-book-sub">Spread ${launchpadSpread + 1} / ${spreads.length}</span></div>
                        <div style="display:flex;gap:6px">
                            <button type="button" class="lb-book-ctrl" data-book-close="1">닫기 ✕</button>
                        </div>
                    </div>
                    <div class="lb-book-spread">
                        <div class="lb-book-page is-left">${cur.left}</div>
                        <div class="lb-book-page is-right">${cur.right}</div>
                        ${leafHtml}
                    </div>
                    <div class="lb-book-foot">
                        <button type="button" class="lb-book-ctrl" data-book-page="prev"${launchpadSpread <= 0 ? ' disabled' : ''}>‹ 이전 장</button>
                        <span>📌 버튼으로 플로팅바 고정 · ← / → 키로 책장 넘기기</span>
                        <button type="button" class="lb-book-ctrl" data-book-page="next"${launchpadSpread >= spreads.length - 1 ? ' disabled' : ''}>다음 장 ›</button>
                    </div>
                </div>`;
        };

        const flipSpread = (dir) => {
            const spreads = buildLaunchpadPages();
            const nextIdx = dir === 'next' ? Math.min(spreads.length - 1, launchpadSpread + 1) : Math.max(0, launchpadSpread - 1);
            if (nextIdx === launchpadSpread) return false;
            launchpadSpread = nextIdx;
            launchpadFlipDir = dir;
            renderLaunchpad();
            setTimeout(() => { launchpadFlipDir = ''; }, 440);
            return true;
        };

        const closeLaunchpad = (options = {}) => {
            const doc = pluginDoc();
            if (launchpadEl) {
                try { launchpadEl.remove(); } catch (_) {}
                launchpadEl = null;
            }
            if (launchpadKeyHandler) {
                try { doc?.removeEventListener?.('keydown', launchpadKeyHandler, true); } catch (_) {}
                launchpadKeyHandler = null;
            }
            launchpadFlipDir = '';
            if (options?.keepContainer !== true && !LibraGUI.isOpen() && !doc?.querySelector?.('.libra-ext-app-overlay')) {
                try { void getLibraApiBridge()?.hideContainer?.(); } catch (_) {}
            }
            return true;
        };

        const openLaunchpad = async () => {
            if (destroyed || libraMainUnloaded) return { ok: false };
            await loadPrefs();
            const doc = pluginDoc();
            if (!doc) return { ok: true, headless: true, spreads: buildLaunchpadPages().length };
            closeLaunchpad({ keepContainer: true });
            const wrap = doc.createElement('div');
            wrap.id = LAUNCHPAD_ID;
            wrap.addEventListener('click', async (ev) => {
                const t = ev?.target;
                if (t === wrap || t?.closest?.('[data-book-close]')) { closeLaunchpad(); return; }
                const pageBtn = t?.closest?.('[data-book-page]');
                if (pageBtn) {
                    const dir = pageBtn.getAttribute('data-book-page');
                    if (dir === 'next' || dir === 'prev') flipSpread(dir);
                    return;
                }
                const pinNode = t?.closest?.('[data-book-pin]');
                if (pinNode) {
                    ev?.stopPropagation?.();
                    const key = pinNode.getAttribute('data-book-pin') || '';
                    if (key) {
                        const idx = prefs.pinnedKeys.indexOf(key);
                        if (idx >= 0) prefs.pinnedKeys.splice(idx, 1);
                        else prefs.pinnedKeys.push(key);
                        await savePrefs();
                        renderLaunchpad();
                        await syncBar();
                    }
                    return;
                }
                const tile = t?.closest?.('[data-book-act]');
                if (!tile) return;
                const kind = tile.getAttribute('data-book-act');
                if (kind === 'dock') {
                    const extId = tile.getAttribute('data-ext') || '';
                    const btnId = tile.getAttribute('data-btn') || '';
                    closeLaunchpad();
                    await runDockItem(extId, btnId);
                } else if (kind === 'app') {
                    const extId = tile.getAttribute('data-ext') || '';
                    closeLaunchpad({ keepContainer: true });
                    await ExtensionKernel.openUiApp(extId, {});
                } else if (kind === 'core') {
                    const act = tile.getAttribute('data-act') || '';
                    const arg = tile.getAttribute('data-arg') || '';
                    if (act === 'hub') {
                        closeLaunchpad({ keepContainer: true });
                        await LibraGUI.open({ page: arg || 'home' });
                    } else if (act === 'sync') {
                        closeLaunchpad();
                        await LongTermMemory.syncNow({});
                    } else if (act === 'reset-pos') {
                        await resetPosition();
                        renderLaunchpad();
                    }
                }
            });
            launchpadKeyHandler = (ev) => {
                if (ev?.key === 'Escape') { closeLaunchpad(); return; }
                if (ev?.key === 'ArrowRight') flipSpread('next');
                if (ev?.key === 'ArrowLeft') flipSpread('prev');
            };
            try { doc.addEventListener?.('keydown', launchpadKeyHandler, true); } catch (_) {}
            doc.body.appendChild(wrap);
            launchpadEl = wrap;
            launchpadSpread = 0;
            launchpadFlipDir = '';
            renderLaunchpad();
            try { await getLibraApiBridge()?.showContainer?.('fullscreen'); } catch (_) {}
            return { ok: true, spread: launchpadSpread, totalSpreads: buildLaunchpadPages().length };
        };

        const setPosition = async (x, y) => {
            await loadPrefs();
            prefs.pos = { x: Math.max(8, Math.round(Number(x || 18))), y: Math.max(8, Math.round(Number(y || 14))) };
            await savePrefs();
            if (prefs.enabled && barEl) {
                const doc = rootDoc || await ensureHostDoc().catch(() => null);
                const alive = barEl.isConnected === true || (doc ? Boolean(await safeQuery(doc, `[${BAR_ATTR}="root"]`)) : false);
                if (alive) {
                    await setStyleAttr(barEl, buildBarStyleString(prefs.pos, false, prefs.minimized));
                    lastBarSig = computeBarSignature(prefs.minimized ? [] : resolveBarActions());
                    return { ...prefs.pos };
                }
                await syncBar({ force: true });
                return { ...prefs.pos };
            }
            await syncBar();
            return { ...prefs.pos };
        };

        const resetPosition = async () => {
            await loadPrefs();
            prefs.pos = null;
            prefs.minimized = false;
            await savePrefs();
            await syncBar();
            return true;
        };

        const setEnabled = async (on) => {
            await loadPrefs();
            prefs.enabled = Boolean(on);
            await savePrefs();
            await syncBar();
            return prefs.enabled;
        };

        const setMinimized = async (on) => {
            await loadPrefs();
            prefs.minimized = Boolean(on);
            await savePrefs();
            await syncBar();
            return prefs.minimized;
        };

        const scheduleRefresh = () => {
            if (destroyed || libraMainUnloaded) return;
            if (refreshTimer) clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => {
                refreshTimer = null;
                void syncBar();
                if (launchpadEl) renderLaunchpad();
            }, 120);
        };

        const scheduleBootRetry = () => {
            if (destroyed || libraMainUnloaded || bootRetryTimer || bootRetryCount >= 5) return;
            const delays = [1000, 2500, 5000, 8000, 12000];
            const waitMs = delays[bootRetryCount] || 5000;
            bootRetryCount += 1;
            bootRetryTimer = trackTimeout(async () => {
                bootRetryTimer = null;
                if (destroyed || libraMainUnloaded || !prefs.enabled) return;
                const ok = await syncBar().catch(() => false);
                if (!ok && prefs.enabled) scheduleBootRetry();
            }, waitMs);
        };

        const mount = async () => {
            if (destroyed || libraMainUnloaded) return false;
            await loadPrefs();
            if (!unsubKernel) unsubKernel = ExtensionKernel.subscribe(() => scheduleRefresh());
            const ok = await syncBar();
            if (!ok && prefs.enabled) scheduleBootRetry();
            return ok;
        };

        const destroy = async () => {
            destroyed = true;
            if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
            if (bootRetryTimer) { clearTrackedTimeout(bootRetryTimer); bootRetryTimer = null; }
            try { unsubKernel?.(); } catch (_) {}
            unsubKernel = null;
            closeLaunchpad({ keepContainer: true });
            await removeHostStyleAndBar();
        };

        return Object.freeze({
            mount,
            destroy,
            refresh: (opts) => syncBar(opts),
            openLaunchpad,
            closeLaunchpad,
            flipSpread,
            setPosition,
            resetPosition,
            setEnabled,
            setMinimized,
            invoke: runDockItem,
            listButtons: () => ExtensionKernel.listDockButtons(),
            getState: () => ({
                enabled: prefs.enabled,
                mounted: Boolean(barEl),
                hasHostDom: Boolean(rootDoc),
                pos: prefs.pos ? { ...prefs.pos } : null,
                minimized: prefs.minimized,
                pinnedKeys: prefs.pinnedKeys.slice(),
                launchpadOpen: Boolean(launchpadEl),
                spread: launchpadSpread
            })
        });
    })();


    // ══════════════════════════════════════════════════════════════
    // [BOOT] Registration, public API and lifecycle
    // ══════════════════════════════════════════════════════════════
    const LIBRA_GUI_BOOT_STATE = { setting: false, chat: false, hamburger: false };
    let guiBootstrapTimer = null;

    const runSelfCheck = async () => {
        const db = await LibraDbMemoryEngine.selfCheck().catch(err => ({ ok: false, error: String(err?.message || err) }));
        const extensions = await ExtensionKernel.selfCheck().catch(() => ({}));
        return {
            ok: Boolean(db?.ok),
            coreVersion: LIBRA_CORE_VERSION,
            link: { running: LinkBridge.isRunning(), pending: LinkBridge.pendingCount() },
            ai: AIConnection.getStatus(),
            embedding: { configured: isEmbeddingConfigured(CORE_CONFIG) },
            permissions: LibraPermissions.getState(),
            db,
            extensions
        };
    };

    const openLibraGui = () => LibraGUI.open({}).catch((err) => console.error('[LIBRA] GUI open failed:', err?.stack || err?.message || err));
    const isDuplicateRegistrationError = (error) => /already|duplicate|exist/i.test(String(error?.message || error || ''));
    const registerGuiEntrypoints = async () => {
        const R = getLibraApiBridge();
        if (!R || (typeof R.registerSetting !== 'function' && typeof R.registerButton !== 'function')) return false;
        if (!LIBRA_GUI_BOOT_STATE.setting && typeof R.registerSetting === 'function') {
            try {
                await R.registerSetting('LIBRA World Manager', openLibraGui, '⚖️', 'html', 'libra-world-manager');
                LIBRA_GUI_BOOT_STATE.setting = true;
            } catch (error) {
                if (isDuplicateRegistrationError(error)) LIBRA_GUI_BOOT_STATE.setting = true;
            }
        }
        for (const location of ['chat', 'hamburger']) {
            if (LIBRA_GUI_BOOT_STATE[location] || typeof R.registerButton !== 'function') continue;
            try {
                await R.registerButton({ name: 'LIBRA', icon: '⚖️', iconType: 'html', location, id: `libra-world-manager-${location}` }, openLibraGui);
                LIBRA_GUI_BOOT_STATE[location] = true;
            } catch (error) {
                if (isDuplicateRegistrationError(error)) LIBRA_GUI_BOOT_STATE[location] = true;
            }
        }
        return LIBRA_GUI_BOOT_STATE.setting || LIBRA_GUI_BOOT_STATE.chat || LIBRA_GUI_BOOT_STATE.hamburger;
    };
    const scheduleGuiBootstrap = () => {
        let attempts = 0;
        const tick = async () => {
            guiBootstrapTimer = null;
            if (libraMainUnloaded) return;
            attempts += 1;
            const ready = await registerGuiEntrypoints();
            if (!ready && attempts < 60 && !libraMainUnloaded) guiBootstrapTimer = trackTimeout(tick, 500);
        };
        void tick();
    };

    const cleanupRuntime = async (options = {}) => {
        if (libraMainUnloaded) return false;
        const reason = String(options?.reason || 'unload');
        libraMainUnloaded = true;
        try { MemorySync.cancelAll(); } catch (_) {}
        try { LibraGUI.close(); } catch (_) {}
        try { await LinkBridge.stop(reason); } catch (_) {}
        try { await LibraBookDock.destroy(); } catch (_) {}
        try { await ExtensionKernel.cleanupAll({ reason }); } catch (_) {}
        runtimeTimers.forEach(h => clearTimeout(h));
        runtimeTimers.clear();
        if (guiBootstrapTimer) clearTimeout(guiBootstrapTimer);
        const api = getLibraApiBridge();
        try { if (beforeRequestReplacer) await api?.removeRisuReplacer?.('beforeRequest', beforeRequestReplacer); } catch (_) {}
        try { if (afterRequestReplacer) await api?.removeRisuReplacer?.('afterRequest', afterRequestReplacer); } catch (_) {}
        try { LibraDbMemoryEngine.cleanup?.(); } catch (_) {}
        try {
            if (globalThis.__LIBRA_CORE_RUNTIME__?.cleanup === cleanupRuntime) delete globalThis.__LIBRA_CORE_RUNTIME__;
            if (globalThis.LIBRA?.coreVersion === LIBRA_CORE_VERSION) delete globalThis.LIBRA;
            if (globalThis.LIBRA_ExtensionKernel === ExtensionKernelPublic) delete globalThis.LIBRA_ExtensionKernel;
        } catch (_) {}
        return true;
    };

    // In-realm extension API (tests, or a plugin host that shares one realm). Independent
    // RisuAI plugins use LibraLink instead (sdk/libra-link.js).
    const ExtensionKernelPublic = Object.freeze({
        apiVersion: ExtensionKernel.apiVersion,
        coreVersion: LIBRA_CORE_VERSION,
        define: (manifest, factory) => ExtensionKernel.define(manifest, factory),
        unregister: (extId) => ExtensionKernel.unregister(extId),
        list: () => ExtensionKernel.list(),
        get: (extId) => ExtensionKernel.get(extId),
        openApp: (target, ctx) => ExtensionKernel.openUiApp(target, ctx),
        closeApp: (target) => ExtensionKernel.closeUiApp(target),
        listApps: (ctx) => ExtensionKernel.listUiApps(ctx),
        dispatchAction: (target, action, payload, ctx) => ExtensionKernel.dispatchUiAction(target, action, payload, ctx),
        services: Object.freeze({
            get: (name) => ExtensionKernel.getService(name),
            has: (name) => ExtensionKernel.hasService(name),
            list: () => ExtensionKernel.listServices()
        })
    });

    try {
        const loaded = await ConfigStore.load();
        MemoryState.isInitialized = true;

        globalThis.__LIBRA_CORE_RUNTIME__ = { cleanup: cleanupRuntime, version: LIBRA_CORE_VERSION };
        globalThis.LIBRA_ExtensionKernel = ExtensionKernelPublic;
        globalThis.LIBRA = Object.freeze({
            coreVersion: LIBRA_CORE_VERSION,
            pluginName: LIBRA_CORE_PLUGIN_NAME,
            repo: LIBRA_REPO_URL,
            Config: Object.freeze({ get: () => ConfigStore.describe(), update: (patch) => ConfigStore.update(patch) }),
            Memory: LongTermMemory,
            OOC: Object.freeze({
                getState: () => ({ autoSilence: CORE_CONFIG.memory.oocAutoSilence, manualMode: CORE_CONFIG.memory.oocMode, lastRequest: MemoryState.lastRequestOoc }),
                setMode: (on) => ConfigStore.update({ memory: { oocMode: Boolean(on) } }),
                parseRequest: LibraDbMemoryEngine.parseOocRequest,
                isOocText: LibraDbMemoryEngine.isOocMessage
            }),
            SourceFilter: Object.freeze({
                getTags: () => CORE_CONFIG.memory.sourceIgnoreTags.slice(),
                setTags: (tags) => {
                    const normTags = normalizeSourceIgnoreTags(tags);
                    let nextRules = null;
                    if (CORE_CONFIG.memory.sourceRules && typeof CORE_CONFIG.memory.sourceRules === 'object') {
                        const prev = CORE_CONFIG.memory.sourceRules;
                        const objEntries = (prev.ignoredTags || []).filter(x => typeof x === 'object');
                        try { nextRules = normalizeSourceRules({ ...prev, ignoredTags: [...normTags, ...objEntries] }); } catch (_) {}
                    }
                    return ConfigStore.update({ memory: { sourceIgnoreTags: normTags, sourceRules: nextRules } });
                },
                getRules: () => resolveEffectiveSourceRules({ sourceRules: CORE_CONFIG.memory.sourceRules, sourceIgnoreTags: CORE_CONFIG.memory.sourceIgnoreTags }),
                setRules: (rules) => {
                    const norm = normalizeSourceRules(rules);
                    return ConfigStore.update({ memory: { sourceRules: norm, sourceIgnoreTags: norm.ignoredTags.filter(x => typeof x === 'string') } });
                },
                resetRules: () => {
                    const def = defaultSourceRules();
                    return ConfigStore.update({ memory: { sourceRules: null, sourceIgnoreTags: [...DEFAULT_SOURCE_IGNORE_TAGS] } }).then(() => def);
                },
                defaultRules: defaultSourceRules,
                normalizeRules: normalizeSourceRules,
                inferTag: inferSourceTag,
                project: projectSourceRules,
                scanChat: scanChatSourceTags,
                cleanText: LibraDbMemoryEngine.cleanSourceText,
                normalizeTags: normalizeSourceIgnoreTags
            }),
            AI: AIConnection,
            Embedding: EmbeddingConnection,
            Extensions: ExtensionKernelPublic,
            Installer,
            BookDock: LibraBookDock,
            Permissions: LibraPermissions,
            GUI: Object.freeze({ open: (page) => LibraGUI.open({ page }), close: () => LibraGUI.close(), isOpen: () => LibraGUI.isOpen() }),
            Activity: Object.freeze({ list: (n) => ActivityLog.list(n) }),
            SelfCheck: runSelfCheck,
            DbMemoryEngine: LibraDbMemoryEngine,
            _internal: Object.freeze({ ExtensionKernel, LinkBridge, RequestPipeline, MemorySync, LibraGUI, LibraBookDock, LibraPermissions, CORE_CONFIG, MemoryState })
        });

        await LibraPermissions.requestAll({ force: false }).catch((err) => {
            console.warn('[LIBRA] Startup permission request failed:', err?.message || err);
        });

        beforeRequestReplacer = RequestPipeline.beforeRequest;
        afterRequestReplacer = RequestPipeline.afterRequest;
        const api = getLibraApiBridge();
        await api?.addRisuReplacer?.('beforeRequest', beforeRequestReplacer);
        await api?.addRisuReplacer?.('afterRequest', afterRequestReplacer);

        await LinkBridge.start();
        await ExtensionKernel.bootPending();
        await LibraBookDock.mount().catch((err) => { console.warn('[LIBRA] BookDock mount failed:', err?.message || err); return false; });
        scheduleGuiBootstrap();
        try { api?.onUnload?.(() => cleanupRuntime({ reason: 'unload' })); } catch (_) {}

        if (CORE_CONFIG.masterEnabled && CORE_CONFIG.memory.enabled) MemorySync.schedule({ reason: 'boot' }, 2500);

        // "처음 시작하기" opens by itself exactly once on a fresh install.
        if (!CORE_CONFIG.setup.completed && !CORE_CONFIG.setup.step) {
            await ConfigStore.update({ setup: { step: 'welcome' } });
            trackTimeout(() => { void LibraGUI.open({}); }, 1200);
        }
        console.log(`[LIBRA] World Manager v${LIBRA_CORE_VERSION} ready (config: ${loaded.source}, LibraLink: ${LinkBridge.isRunning() ? 'on' : 'off'})`);
    } catch (err) {
        console.error('[LIBRA] World Manager boot failed:', err?.stack || err?.message || err);
    }
})();
