'use strict';
// ARAYA (araya:v1:*) storage takeover regression, ported unchanged from the v3 suite (test 22).
// The memory engine moved into LIBRA World Manager v4 byte-for-byte, so the same contract holds.
const assert = require('assert');

module.exports = async function verifyArayaTakeover(h, LIBRA) {
    const dbMem = LIBRA.DbMemoryEngine;
    const memEngine = { CONFIG: LIBRA._internal.CORE_CONFIG };
    const charObj = h.mockChar;
    const arayaProfile16 = dbMem.fnv1a64('openai|https://api.openai.com/v1/embeddings|text-embedding-3-small|0');

    const makeArayaTurnChain = (rawMsgs) => {
        let prev = 'genesis';
        return rawMsgs.map(([u, a], idx) => {
            const cHash = dbMem.fnv1a64(`${u}\u0000${a}`);
            const ch = dbMem.fnv1a64(`${prev}\u0001${cHash}`);
            prev = ch;
            return { idx, u, a, cHash, ch };
        });
    };

    // Case A: Exact key match + 0-based turnIdx + inherited turn + episode + Int8 vectors + custom chat cfg
    const chatA = {
        id: 'chat-araya-A',
        name: 'ARAYA Legacy Chat A',
        isStreaming: false,
        localLore: [],
        message: [
            { role: 'user', chatId: 'a-u1', data: '종탑 광장에 안개가 짙게 깔렸다.' },
            { role: 'char', chatId: 'a-c1', data: '에리스가 랜턴을 들어올리며 성문을 가리켰다.' },
            { role: 'user', chatId: 'a-u2', data: '서지훈과 함께 종탑 지하 계단으로 내려갔다.' },
            { role: 'char', chatId: 'a-c2', data: '지하 서고에서 낡은 청동 열쇠를 발견했다.' }
        ]
    };
    const keyA = dbMem.makeChatKey(charObj, chatA, 0, 1);
    const chainA = makeArayaTurnChain([
        ['종탑 광장에 안개가 짙게 깔렸다.', '에리스가 랜턴을 들어올리며 성문을 가리켰다.'],
        ['서지훈과 함께 종탑 지하 계단으로 내려갔다.', '지하 서고에서 낡은 청동 열쇠를 발견했다.']
    ]);
    const inhIdA = 'araya_inh_001';
    const qVecA0 = dbMem.quantizeVector([0.92, 0.2, 0.15, 0.42]);
    const qVecA1 = dbMem.quantizeVector([0.88, 0.82, 0.25, 0.40]);
    const qEpVecA = dbMem.quantizeVector([0.9, 0.55, 0.2, 0.41]);

    h.storageMap.set('araya:v1:cfg', {
        embeddingEnabled: true,
        embeddingProvider: 'openai',
        embeddingUrl: 'https://api.openai.com/v1/embeddings',
        embeddingKey: 'sk-araya-legacy-key',
        embeddingModel: 'text-embedding-3-small',
        embeddingDims: 0
    });

    const recInhA = {
        id: inhIdA,
        turnIdx: 0,
        origin: 'inherited',
        favorite: true,
        muted: false,
        rawU: '',
        rawA: '과거 성당 지하 봉인 기록',
        cleanU: '',
        cleanA: '과거 성당 지하 봉인 기록',
        contentHash: dbMem.fnv1a64('과거 성당 지하 봉인 기록'),
        packet: {
            source: 'manual',
            partial: false,
            s: '성당 지하 봉인이 약화되기 시작함',
            loc: '성당 지하',
            time: 'D1 밤',
            cal: '',
            cast: ['에리스'],
            axes: {
                E: [{ key: '에리스.지식', text: '청동 열쇠 문양을 기억함' }],
                W: [{ key: '성당 지하', text: '오래된 봉인 문이 존재함' }],
                N: [{ key: '과거 봉인', text: '자정마다 봉인 약화 보고됨' }],
                P: [{ key: '봉인 조사', text: '지하 서고 열쇠 확보 필요' }]
            },
            resolved: []
        },
        createdAt: 1700000000000,
        updatedAt: 1700000000000
    };
    const recA0 = {
        id: chainA[0].ch,
        turnIdx: 0, // ARAYA uses 0-based turnIdx
        msgChatIds: ['a-u1', 'a-c1'],
        origin: 'live',
        favorite: false,
        muted: false,
        rawU: chainA[0].u,
        rawA: chainA[0].a,
        cleanU: chainA[0].u,
        cleanA: chainA[0].a,
        contentHash: chainA[0].cHash,
        packet: {
            source: 'llm',
            partial: false,
            s: '종탑 광장 안개 속에서 에리스가 성문을 가리켰다.',
            loc: '종탑 광장',
            time: '밤',
            cal: '',
            cast: ['에리스'],
            axes: {
                E: [{ key: '에리스.태도', text: '경계하며 랜턴으로 길 안내' }],
                W: [{ key: '종탑 광장', text: '짙은 밤안개 형성' }],
                N: [{ key: '광장 출발', text: '성문 방향 확인' }],
                P: [{ key: '지하 진입', text: '종탑 지하 조사 예정' }]
            },
            resolved: []
        },
        createdAt: 1700000100000,
        updatedAt: 1700000100000
    };
    const recA1 = {
        id: chainA[1].ch,
        turnIdx: 1, // 0-based
        msgChatIds: ['a-u2', 'a-c2'],
        origin: 'live',
        favorite: true,
        muted: false,
        rawU: chainA[1].u,
        rawA: chainA[1].a,
        cleanU: chainA[1].u,
        cleanA: chainA[1].a,
        contentHash: chainA[1].cHash,
        packet: {
            source: 'llm',
            partial: false,
            s: '서지훈과 에리스가 종탑 지하 서고에서 청동 열쇠를 확보했다.',
            loc: '종탑 지하 서고',
            time: '밤 11:20',
            cal: '',
            cast: ['에리스', '서지훈'],
            axes: {
                E: [{ key: '서지훈.소지품', text: '청동 열쇠 획득' }],
                W: [{ key: '종탑 지하 서고', text: '고서적과 자물쇠 보관' }],
                N: [{ key: '열쇠 발견', text: '지하 서고에서 청동 열쇠 입수' }],
                P: []
            },
            resolved: ['봉인 조사']
        },
        createdAt: 1700000200000,
        updatedAt: 1700000200000
    };
    const epA = {
        id: `ep_${dbMem.fnv1a64(`${chainA[0].ch},${chainA[1].ch}`)}`,
        seq: 1,
        origin: 'live',
        turnIds: [chainA[0].ch, chainA[1].ch],
        startTurnIdx: 0, // 0-based
        endTurnIdx: 1,   // 0-based
        timeRange: 'D1 밤',
        favorite: false,
        packet: {
            source: 'llm',
            partial: false,
            s: '종탑 광장을 거쳐 지하 서고에서 청동 열쇠를 찾은 1막',
            loc: '종탑 지하 서고',
            time: 'D1 밤',
            cal: '',
            cast: ['에리스', '서지훈'],
            axes: { E: [], W: [], N: [{ key: '1막 요약', text: '청동 열쇠 확보 완료' }], P: [] },
            resolved: ['봉인 조사']
        },
        updatedAt: 1700000250000
    };

    h.storageMap.set(`araya:v1:c:${keyA}:cfg`, { embeddingProvider: 'openai', embeddingModel: 'text-embedding-3-small', totalBudgetChars: 5000 });
    h.storageMap.set(`araya:v1:c:${keyA}:manifest`, {
        schema: 'araya.manifest.v1',
        chatKey: keyA,
        updatedAt: 1700000250000,
        activeChain: [chainA[0].ch, chainA[1].ch],
        inheritedIds: [inhIdA],
        chunkIds: [0],
        recordToChunk: { [inhIdA]: 0, [chainA[0].ch]: 0, [chainA[1].ch]: 0 },
        totalRecords: 3,
        dormantCount: 0,
        lastSceneHead: { id: chainA[1].ch, turnIdx: 1, s: recA1.packet.s, loc: '종탑 지하 서고', time: '밤 11:20', cast: ['에리스', '서지훈'] },
        nextEpisodeSeq: 2,
        storyClock: { year: 2000, month: 1, day: 1, display: 'D1 밤' },
        storyClockSeed: { year: 2000, month: 1, day: 1 },
        chatRegex: [{ comment: 'araya-re', in: 'foo', out: 'bar', type: 'editprocess', flag: 'g', ableFlag: false }],
        regexOff: [],
        aliases: { '에리스': ['Eris'] },
        charName: '에리스',
        personaName: '서지훈',
        branchProbe: 'done'
    });
    h.storageMap.set(`araya:v1:c:${keyA}:chunk:0`, { chunkId: 0, records: [recInhA, recA0, recA1] });
    h.localVecMap.set(`araya:v1:c:${keyA}:vec:0`, {
        chunkId: 0,
        entries: {
            [chainA[0].ch]: { profileKey: arayaProfile16, ...qVecA0 },
            [chainA[1].ch]: { profileKey: arayaProfile16, ...qVecA1 }
        }
    });
    h.storageMap.set(`araya:v1:c:${keyA}:episodes`, { episodes: [epA] });
    h.localVecMap.set(`araya:v1:c:${keyA}:epvec`, {
        entries: {
            [epA.id]: { profileKey: arayaProfile16, ...qEpVecA }
        }
    });

    // Case B: Second ARAYA chat (used later for branch inheritance + bulk takeover)
    const chatB = {
        id: 'chat-araya-B',
        name: 'ARAYA Legacy Chat B',
        isStreaming: false,
        localLore: [],
        message: [
            { role: 'user', chatId: 'b-u1', data: '아침 햇살 아래 도서관 문이 열렸다.' },
            { role: 'char', chatId: 'b-c1', data: '리브라 사서가 고문서를 정리하고 있었다.' },
            { role: 'user', chatId: 'b-u2', data: '고대 지도 두루마리를 건네받았다.' },
            { role: 'char', chatId: 'b-c2', data: '지도에는 북쪽 설산의 유적이 표시되어 있었다.' }
        ]
    };
    const keyB = dbMem.makeChatKey(charObj, chatB, 0, 2);
    const chainB = makeArayaTurnChain([
        ['아침 햇살 아래 도서관 문이 열렸다.', '리브라 사서가 고문서를 정리하고 있었다.'],
        ['고대 지도 두루마리를 건네받았다.', '지도에는 북쪽 설산의 유적이 표시되어 있었다.']
    ]);
    const qVecB0 = dbMem.quantizeVector([0.4, 0.3, 0.9, 0.2]);
    const epB = {
        id: `ep_${dbMem.fnv1a64(`${chainB[0].ch},${chainB[1].ch}`)}`,
        seq: 1,
        origin: 'live',
        turnIds: [chainB[0].ch, chainB[1].ch],
        startTurnIdx: 0,
        endTurnIdx: 1,
        timeRange: 'D2 아침',
        favorite: false,
        packet: { source: 'llm', partial: false, s: '도서관에서 북쪽 설산 유적 지도를 입수했다.', loc: '왕립 도서관', time: '아침', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] },
        updatedAt: 1700000300000
    };
    h.storageMap.set(`araya:v1:c:${keyB}:manifest`, {
        schema: 'araya.manifest.v1',
        chatKey: keyB,
        updatedAt: 1700000300000,
        activeChain: [chainB[0].ch, chainB[1].ch],
        inheritedIds: [],
        chunkIds: [0],
        recordToChunk: { [chainB[0].ch]: 0, [chainB[1].ch]: 0 },
        totalRecords: 2,
        dormantCount: 0,
        nextEpisodeSeq: 2,
        charName: '에리스',
        branchProbe: 'done'
    });
    h.storageMap.set(`araya:v1:c:${keyB}:chunk:0`, {
        chunkId: 0,
        records: [
            {
                id: chainB[0].ch, turnIdx: 0, msgChatIds: ['b-u1', 'b-c1'], origin: 'live',
                rawU: chainB[0].u, rawA: chainB[0].a, cleanU: chainB[0].u, cleanA: chainB[0].a,
                contentHash: chainB[0].cHash,
                packet: { source: 'llm', partial: false, s: '도서관에서 사서를 만남', loc: '왕립 도서관', time: '아침', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] }
            },
            {
                id: chainB[1].ch, turnIdx: 1, msgChatIds: ['b-u2', 'b-c2'], origin: 'live',
                rawU: chainB[1].u, rawA: chainB[1].a, cleanU: chainB[1].u, cleanA: chainB[1].a,
                contentHash: chainB[1].cHash,
                packet: { source: 'llm', partial: false, s: '설산 유적 지도를 얻음', loc: '왕립 도서관', time: '오전', cal: '', cast: ['리브라'], axes: { E: [], W: [], N: [], P: [{ key: '설산 탐사', text: '북쪽 설산 유적 조사' }] }, resolved: [] }
            }
        ]
    });
    h.localVecMap.set(`araya:v1:c:${keyB}:vec:0`, { chunkId: 0, entries: { [chainB[0].ch]: { profileKey: arayaProfile16, ...qVecB0 } } });
    h.storageMap.set(`araya:v1:c:${keyB}:episodes`, { episodes: [epB] });

    // Case C: ARAYA chat with stripped <status> filter drift causing different cleanA/chainHash vs LIBRA
    const rawUserC = '시계탑 앞을 지났다.';
    const rawAsstC = '시계가 울렸다.\n<status>HP 100</status>';
    const cleanAsstC_Araya = '시계가 울렸다.';
    const chatC = {
        id: 'chat-araya-C',
        name: 'ARAYA Drift Chat C',
        isStreaming: false,
        localLore: [],
        message: [
            { role: 'user', chatId: 'c-u1', data: rawUserC },
            { role: 'char', chatId: 'c-c1', data: rawAsstC }
        ]
    };
    const keyC = dbMem.makeChatKey(charObj, chatC, 0, 3);
    const chainC = makeArayaTurnChain([[rawUserC, cleanAsstC_Araya]]);
    const qVecC0 = dbMem.quantizeVector([0.5, 0.4, 0.3, 0.2]);
    const epC = {
        id: `ep_${dbMem.fnv1a64(chainC[0].ch)}`,
        seq: 1,
        origin: 'live',
        turnIds: [chainC[0].ch],
        startTurnIdx: 0,
        endTurnIdx: 0,
        timeRange: 'D1 정오',
        favorite: false,
        packet: { source: 'llm', partial: false, s: '시계탑 앞 사건', loc: '시계탑', time: '정오', cal: '', cast: ['에리스'], axes: { E: [], W: [], N: [], P: [] }, resolved: [] },
        updatedAt: 1700000400000
    };
    h.storageMap.set(`araya:v1:c:${keyC}:manifest`, {
        schema: 'araya.manifest.v1',
        chatKey: keyC,
        updatedAt: 1700000400000,
        activeChain: [chainC[0].ch],
        inheritedIds: [],
        chunkIds: [0],
        recordToChunk: { [chainC[0].ch]: 0 },
        totalRecords: 1,
        dormantCount: 0,
        nextEpisodeSeq: 2,
        branchProbe: 'done'
    });
    h.storageMap.set(`araya:v1:c:${keyC}:chunk:0`, {
        chunkId: 0,
        records: [{
            id: chainC[0].ch, turnIdx: 0, msgChatIds: ['c-u1', 'c-c1'], origin: 'live',
            rawU: rawUserC, rawA: rawAsstC, cleanU: rawUserC, cleanA: cleanAsstC_Araya,
            contentHash: chainC[0].cHash,
            packet: { source: 'llm', partial: false, s: '정오의 시계탑 종소리가 울렸다.', loc: '시계탑', time: '정오', cal: '', cast: ['에리스'], axes: { E: [], W: [], N: [{ key: '시계탑 종', text: '정오 타종' }], P: [] }, resolved: [] }
        }]
    });
    h.localVecMap.set(`araya:v1:c:${keyC}:vec:0`, { chunkId: 0, entries: { [chainC[0].ch]: { profileKey: arayaProfile16, ...qVecC0 } } });
    h.storageMap.set(`araya:v1:c:${keyC}:episodes`, { episodes: [epC] });

    h.storageMap.set('araya:v1:chats', {
        [keyA]: { label: '에리스 ARAYA #1', updatedAt: 1700000250000, activeCount: 3, dormantCount: 0 },
        [keyB]: { label: '에리스 ARAYA #2', updatedAt: 1700000300000, activeCount: 2, dormantCount: 0 },
        [keyC]: { label: '에리스 ARAYA #3', updatedAt: 1700000400000, activeCount: 1, dormantCount: 0 }
    });

    // 1) Auto-takeover on loadChatStore(keyA)
    const llmCallsBefore = h.nativeFetchCalls.filter((c) => !String(c.url).includes('/embeddings')).length;
    const storeA = await dbMem.loadChatStore(keyA, chatA.id);
    const llmCallsAfter = h.nativeFetchCalls.filter((c) => !String(c.url).includes('/embeddings')).length;
    assert.strictEqual(llmCallsAfter, llmCallsBefore, 'ARAYA takeover must be zero-LLM');
    assert.strictEqual(storeA.recordsById.size, 3, 'Must inherit inherited + live ARAYA records');
    assert.strictEqual(storeA.episodesById.size, 1, 'Must inherit ARAYA episodes');
    assert.strictEqual(storeA.vectorsById.size, 2, 'Must inherit ARAYA Int8 turn vectors');
    assert.strictEqual(storeA.episodeVectorsById.size, 1, 'Must inherit ARAYA episode vectors');
    assert.strictEqual(storeA.manifest.arayaInherited?.sourceChatKey, keyA, 'Manifest must record ARAYA inheritance provenance');
    assert.strictEqual(storeA.manifest.chatRegex?.length, 1, 'Must preserve ARAYA chatRegex');
    assert.strictEqual(storeA.manifest.arayaChatCfg?.totalBudgetChars, 5000, 'Must preserve ARAYA per-chat cfg');

    // Verify 0-based -> 1-based turnIdx shift
    const loadedRecA0 = storeA.recordsById.get(chainA[0].ch);
    const loadedRecA1 = storeA.recordsById.get(chainA[1].ch);
    const loadedEpA = storeA.episodesById.get(epA.id);
    assert.strictEqual(loadedRecA0.turnIdx, 1, 'Live turn 0 from ARAYA must shift to 1');
    assert.strictEqual(loadedRecA1.turnIdx, 2, 'Live turn 1 from ARAYA must shift to 2');
    assert.strictEqual(loadedEpA.startTurnIdx, 1, 'Episode startTurnIdx must shift to 1');
    assert.strictEqual(loadedEpA.endTurnIdx, 2, 'Episode endTurnIdx must shift to 2');

    // Verify zero-LLM ContinuityState reduction + semantic hybrid recall using ARAYA vectors
    assert.ok(storeA.continuityState && storeA.continuityState.status !== 'empty', 'ContinuityState must hydrate from ARAYA packets');
    const profLibra = dbMem.embeddingProfileKey(memEngine.CONFIG);
    assert.strictEqual(dbMem.isVectorProfileMatch(storeA.vectorsById.get(chainA[0].ch), profLibra, memEngine.CONFIG, 4), true, 'ARAYA 16-char profileKey must match LIBRA embed config');
    const recallA = await dbMem.buildRecallContext(storeA, [{ role: 'user', content: '종탑 지하 청동 열쇠가 어디 있었지?' }], { excludeRecentTurns: 0 });
    assert.strictEqual(recallA.stats.mode, 'semantic_hybrid', 'Recall must execute semantic_hybrid search on inherited ARAYA vectors');
    assert.ok(recallA.block.includes('종탑 지하 서고'), 'Recall must surface inherited ARAYA turn details');

    const syncStatA = await dbMem.getSyncStatus({ chat: chatA, char: charObj });
    assert.strictEqual(syncStatA.arayaInherited, true);
    assert.strictEqual(syncStatA.arayaSourceKey, keyA);

    // 2) Non-destructive preservation + idempotent reload from libra:mem:v1:*
    assert.ok(h.storageMap.has(`araya:v1:c:${keyA}:manifest`), 'Original ARAYA manifest key must remain untouched');
    assert.ok(h.localVecMap.has(`araya:v1:c:${keyA}:vec:0`), 'Original ARAYA vector key must remain untouched');
    dbMem.cleanup();
    const reloadedA = await dbMem.loadChatStore(keyA, chatA.id);
    assert.strictEqual(reloadedA.recordsById.size, 3);
    assert.strictEqual(reloadedA.vectorsById.size, 2);
    assert.strictEqual(reloadedA.episodesById.size, 1);

    // 3) Filter-drift chainHash remap keeps packet, vector & episode active
    const storeC = await dbMem.loadChatStore(keyC, chatC.id);
    await dbMem.syncLiveChat(storeC, chatC, 'Drift C');
    const activeC = dbMem.getActiveRecords(storeC);
    const epsC = dbMem.getActiveEpisodes(storeC);
    assert.strictEqual(activeC.length, 1);
    assert.strictEqual(activeC[0].packet.loc, '시계탑', 'Packet must survive rawA vs cleanA drift via rawU/rawA match');
    assert.strictEqual(epsC.length, 1, 'Episode turnIds must remap to new chainHash after filter drift');
    assert.ok(storeC.vectorsById.has(activeC[0].id), 'Vector must copy to remapped chainHash');

    // 4) Cross-engine branch inheritance from ARAYA-only parent chat B (never yet copied to LIBRA!)
    const forkChatB = {
        id: 'chat-fork-from-araya-B',
        name: 'Forked From ARAYA B',
        isStreaming: false,
        localLore: [],
        message: [
            ...chatB.message.map((m) => ({ ...m })),
            { role: 'user', chatId: 'fb-u3', data: '설산 입구에 도착했다.' },
            { role: 'char', chatId: 'fb-c3', data: '눈보라가 거세지기 시작했다.' }
        ]
    };
    const forkKeyB = dbMem.makeChatKey(charObj, forkChatB, 0, 9);
    const forkStore = await dbMem.loadChatStore(forkKeyB, forkChatB.id);
    await dbMem.syncLiveChat(forkStore, forkChatB, 'Fork B');
    assert.strictEqual(forkStore.manifest.branchedFrom?.source, 'araya', 'Branch inheritance must discover ARAYA-only parent chat');
    assert.strictEqual(forkStore.manifest.branchedFrom?.chatKey, keyB);
    assert.strictEqual(dbMem.getActiveEpisodes(forkStore).length, 1, 'Forked chat must inherit ARAYA parent episodes');
    assert.ok(forkStore.vectorsById.has(chainB[0].ch), 'Forked chat must inherit ARAYA parent vectors');

    // 5) listArayaChats + takeoverAllArayaChats + importArayaEmbeddingConfig
    const listBefore = await dbMem.listArayaChats();
    assert.strictEqual(listBefore.totalCount, 3);
    const bStatusBefore = listBefore.chats.find((c) => c.chatKey === keyB);
    assert.strictEqual(bStatusBefore?.inherited, false, 'Chat B itself is still pending before bulk takeover');

    const bulkRes = await dbMem.takeoverAllArayaChats({ overwrite: false, importEmbeddingConfigIfEmpty: true });
    assert.strictEqual(bulkRes.ok, true);
    assert.strictEqual(bulkRes.totalChats, 3);
    assert.strictEqual(bulkRes.inheritedChats, 1, 'Only pending Chat B should be newly inherited');
    assert.strictEqual(bulkRes.skippedChats, 2, 'Already inherited Chat A and Chat C should be skipped');
    assert.strictEqual(bulkRes.embedImport?.reason, 'libra_embed_already_configured');

    const prevEmbedCfg = { ...memEngine.CONFIG.embed };
    try {
        memEngine.CONFIG.embed.key = '';
        const impRes = await dbMem.importArayaEmbeddingConfig({ onlyIfEmpty: true });
        assert.strictEqual(impRes.imported, true, 'Must import ARAYA embedding config when LIBRA key is empty');
        assert.strictEqual(memEngine.CONFIG.embed.key, 'sk-araya-legacy-key');
    } finally {
        Object.assign(memEngine.CONFIG.embed, prevEmbedCfg);
    }
};
