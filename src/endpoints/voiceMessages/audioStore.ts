/**
 * Where recordings are kept. Uses R2 (VOICE_BUCKET) when that binding exists,
 * otherwise Workers KV (VOICE_KV), which works on the free plan without
 * enabling R2. KV values can be up to 25 MiB, above our 20 MiB upload cap.
 */
type StoredAudio = { body: ReadableStream; size: number | null };

type AudioEnv = { VOICE_BUCKET?: R2Bucket; VOICE_KV?: KVNamespace };

function backend(env: AudioEnv) {
	if (env.VOICE_BUCKET) return { r2: env.VOICE_BUCKET };
	if (env.VOICE_KV) return { kv: env.VOICE_KV };
	throw new Error("No audio storage configured: bind VOICE_BUCKET (R2) or VOICE_KV (KV)");
}

export async function putAudio(
	env: AudioEnv,
	key: string,
	file: File,
	contentType: string,
	messageId: string,
): Promise<void> {
	const b = backend(env);
	if (b.r2) {
		await b.r2.put(key, file.stream(), {
			httpMetadata: { contentType },
			customMetadata: { messageId },
		});
	} else {
		await b.kv.put(key, await file.arrayBuffer(), {
			metadata: { contentType, messageId },
		});
	}
}

export async function getAudio(env: AudioEnv, key: string): Promise<StoredAudio | null> {
	const b = backend(env);
	if (b.r2) {
		const obj = await b.r2.get(key);
		return obj ? { body: obj.body, size: obj.size } : null;
	}
	const buf = await b.kv.get(key, "arrayBuffer");
	return buf ? { body: new Response(buf).body as ReadableStream, size: buf.byteLength } : null;
}

export async function deleteAudio(env: AudioEnv, key: string): Promise<void> {
	const b = backend(env);
	if (b.r2) await b.r2.delete(key);
	else await b.kv.delete(key);
}
