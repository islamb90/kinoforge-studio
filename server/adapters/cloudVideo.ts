import fs from 'node:fs';
import path from 'node:path';
import type { AspectRatio, CloudVideoModel, RenderJob } from '../../src/types/studio.js';
import { getProviderKey } from './providers.js';

export const CLOUD_VIDEO_MODELS: CloudVideoModel[] = [
  // fal.ai single-key flagship catalog
  {
    id: 'fal-veo3',
    provider: 'fal-ai',
    name: 'Google Veo 3 (via fal.ai)',
    endpoint: 'fal-ai/veo3',
    mode: 'text-to-video',
    supportsAudio: true,
    defaultDuration: 8,
    tagline: 'Flagship cinema motion with native synchronized sound effects & dialogue',
  },
  {
    id: 'fal-veo2',
    provider: 'fal-ai',
    name: 'Google Veo 2 (via fal.ai)',
    endpoint: 'fal-ai/veo2',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'Photorealistic 65mm physics, fluid camera trajectories & lighting',
  },
  {
    id: 'fal-kling-21-t2v',
    provider: 'fal-ai',
    name: 'Kling 2.1 Master T2V (via fal.ai)',
    endpoint: 'fal-ai/kling-video/v2.1/master/text-to-video',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'High-dynamics action choreography, vehicles, water & character motion',
  },
  {
    id: 'fal-kling-21-i2v',
    provider: 'fal-ai',
    name: 'Kling 2.1 Master I2V (via fal.ai)',
    endpoint: 'fal-ai/kling-video/v2.1/master/image-to-video',
    mode: 'image-to-video',
    defaultDuration: 5,
    tagline: 'Turns any uploaded or studio keyframe into true moving cinema video',
  },
  {
    id: 'fal-luma-ray2',
    provider: 'fal-ai',
    name: 'Luma Ray 2 (via fal.ai)',
    endpoint: 'fal-ai/luma-dream-machine/ray-2',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'Natural sweeping camera moves and realistic atmospheric motion',
  },
  {
    id: 'fal-hailuo-02',
    provider: 'fal-ai',
    name: 'MiniMax Hailuo 02 (via fal.ai)',
    endpoint: 'fal-ai/minimax/hailuo-02/standard/text-to-video',
    mode: 'text-to-video',
    defaultDuration: 6,
    tagline: 'Dramatic movie framing and expressive character motion',
  },
  {
    id: 'fal-wan-21',
    provider: 'fal-ai',
    name: 'Wan 2.1 Open-Source (via fal.ai)',
    endpoint: 'fal-ai/wan-t2v',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'Fast, low-cost open-weights video diffusion',
  },
  // Replicate single-key catalog
  {
    id: 'rep-veo3',
    provider: 'replicate',
    name: 'Google Veo 3 (via Replicate)',
    endpoint: 'google/veo-3',
    mode: 'text-to-video',
    supportsAudio: true,
    defaultDuration: 8,
    tagline: 'Direct Replicate hosted Veo 3 with native sound',
  },
  {
    id: 'rep-kling-21',
    provider: 'replicate',
    name: 'Kling v2.1 (via Replicate)',
    endpoint: 'kwaivgi/kling-v2.1',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'Cinematic action & dramatic motion on Replicate',
  },
  {
    id: 'rep-luma-ray2',
    provider: 'replicate',
    name: 'Luma Ray 2 720p (via Replicate)',
    endpoint: 'luma/ray-2-720p',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: '720p photorealistic motion synthesis on Replicate',
  },
  {
    id: 'rep-wan-21',
    provider: 'replicate',
    name: 'Wan 2.1 T2V (via Replicate)',
    endpoint: 'wavespeedai/wan-2.1-t2v-480p',
    mode: 'text-to-video',
    defaultDuration: 5,
    tagline: 'Fast open-weights Wan 2.1 text-to-video on Replicate',
  },
];

function extractVideoUrlDeep(obj: unknown): string | null {
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;

  if (typeof rec.video === 'string' && rec.video.startsWith('http')) return rec.video;
  if (rec.video && typeof rec.video === 'object') {
    const v = rec.video as Record<string, unknown>;
    if (typeof v.url === 'string' && v.url.startsWith('http')) return v.url;
  }
  if (typeof rec.url === 'string' && /\.(mp4|webm|mov)(\?|$)/i.test(rec.url)) return rec.url;
  if (typeof rec.output === 'string' && rec.output.startsWith('http')) return rec.output;
  if (Array.isArray(rec.output)) {
    const first = rec.output.find((x) => typeof x === 'string' && x.startsWith('http'));
    if (typeof first === 'string') return first;
  }
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object') {
      const nested = extractVideoUrlDeep(val);
      if (nested) return nested;
    }
  }
  return null;
}

function fileToDataUri(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Runs a real cloud generative AI video job on fal.ai or Replicate,
 * updates the RenderJob in real time as it polls, and downloads the resulting real .mp4 into rendersDir.
 */
export async function startCloudAiVideoJob(params: {
  modelId: string;
  prompt: string;
  aspectRatio: AspectRatio;
  duration: number;
  imageFilePath?: string;
  job: RenderJob;
  rendersDir: string;
}): Promise<void> {
  const model = CLOUD_VIDEO_MODELS.find((m) => m.id === params.modelId);
  if (!model) {
    throw new Error(`Unknown cloud video model: ${params.modelId}`);
  }

  const apiKey = getProviderKey(model.provider);
  if (!apiKey) {
    const envName = model.provider === 'fal-ai' ? 'FAL_KEY' : 'REPLICATE_API_TOKEN';
    throw new Error(
      `Missing ${envName}. Connect your ${model.provider === 'fal-ai' ? 'fal.ai' : 'Replicate'} API key in Providers (or via the secure credential card) to generate real moving AI video.`,
    );
  }

  const { job } = params;
  job.status = 'rendering';
  job.progress = 8;
  job.logs.push(`Submitting real AI video request to ${model.name} (${model.endpoint})...`);

  if (model.provider === 'fal-ai') {
    await runFalQueueJob(model, apiKey, params);
  } else {
    await runReplicatePredictionJob(model, apiKey, params);
  }
}

async function runFalQueueJob(
  model: CloudVideoModel,
  apiKey: string,
  params: {
    prompt: string;
    aspectRatio: AspectRatio;
    duration: number;
    imageFilePath?: string;
    job: RenderJob;
    rendersDir: string;
  },
): Promise<void> {
  const { job } = params;
  const inputBody: Record<string, unknown> = {
    prompt: params.prompt,
    aspect_ratio: params.aspectRatio,
  };

  if (model.endpoint.includes('veo3')) {
    inputBody.duration = `${Math.min(8, Math.max(4, Math.round(params.duration)))}s`;
    inputBody.generate_audio = true;
  } else if (model.endpoint.includes('kling')) {
    inputBody.duration = params.duration >= 8 ? '10' : '5';
  } else if (model.endpoint.includes('luma')) {
    inputBody.duration = params.duration >= 8 ? '9s' : '5s';
  }

  if (model.mode === 'image-to-video' && params.imageFilePath && fs.existsSync(params.imageFilePath)) {
    inputBody.image_url = fileToDataUri(params.imageFilePath);
    job.logs.push('Attached reference keyframe for image-to-video motion synthesis.');
  }

  const submitRes = await fetch(`https://queue.fal.run/${model.endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(inputBody),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => submitRes.statusText);
    job.status = 'failed';
    job.error = `fal.ai HTTP ${submitRes.status}: ${errText.slice(0, 260)}`;
    job.logs.push(job.error);
    return;
  }

  const submitData = (await submitRes.json()) as {
    request_id?: string;
    status_url?: string;
    response_url?: string;
  };

  const statusUrl =
    submitData.status_url ||
    `https://queue.fal.run/${model.endpoint}/requests/${submitData.request_id}/status`;
  const responseUrl =
    submitData.response_url ||
    `https://queue.fal.run/${model.endpoint}/requests/${submitData.request_id}`;

  job.progress = 18;
  job.logs.push(`fal.ai request queued (${submitData.request_id ?? 'active'}) — generating real video frames...`);

  // Poll up to 6 minutes (72 * 5s)
  for (let i = 0; i < 72; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const stRes = await fetch(statusUrl, {
      headers: { Authorization: `Key ${apiKey}` },
    });
    if (!stRes.ok) continue;
    const stData = (await stRes.json()) as {
      status?: string;
      logs?: Array<{ message?: string }>;
      queue_position?: number;
    };

    if (stData.status === 'IN_QUEUE') {
      job.progress = Math.min(35, 20 + i);
      job.logs = [
        ...job.logs.slice(-12),
        `In fal.ai GPU queue (position ${stData.queue_position ?? 0})...`,
      ];
    } else if (stData.status === 'IN_PROGRESS') {
      job.progress = Math.min(88, 38 + i * 2);
      const latestMsg = stData.logs?.[stData.logs.length - 1]?.message;
      job.logs = [
        ...job.logs.slice(-12),
        latestMsg || `Synthesizing generative video on fal.ai GPU (${job.progress}%)...`,
      ];
    } else if (stData.status === 'COMPLETED') {
      job.progress = 92;
      job.logs.push('Cloud GPU generation completed — downloading MP4...');
      const finalRes = await fetch(responseUrl, {
        headers: { Authorization: `Key ${apiKey}` },
      });
      const finalJson = await finalRes.json();
      const videoUrl = extractVideoUrlDeep(finalJson);
      if (!videoUrl) {
        job.status = 'failed';
        job.error = 'fal.ai completed but response contained no downloadable video URL.';
        return;
      }
      await downloadRemoteVideo(videoUrl, job, params.rendersDir);
      return;
    } else if (stData.status === 'FAILED') {
      job.status = 'failed';
      job.error = 'fal.ai reported generation failure.';
      job.logs.push(job.error);
      return;
    }
  }

  job.status = 'failed';
  job.error = 'fal.ai generation timed out after 6 minutes.';
}

async function runReplicatePredictionJob(
  model: CloudVideoModel,
  apiKey: string,
  params: {
    prompt: string;
    aspectRatio: AspectRatio;
    duration: number;
    imageFilePath?: string;
    job: RenderJob;
    rendersDir: string;
  },
): Promise<void> {
  const { job } = params;
  const input: Record<string, unknown> = {
    prompt: params.prompt,
    aspect_ratio: params.aspectRatio,
  };
  if (model.endpoint.includes('kling') || model.endpoint.includes('luma')) {
    input.duration = Math.min(10, Math.max(5, Math.round(params.duration)));
  }

  const createRes = await fetch(`https://api.replicate.com/v1/models/${model.endpoint}/predictions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ input }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => createRes.statusText);
    job.status = 'failed';
    job.error = `Replicate HTTP ${createRes.status}: ${errText.slice(0, 260)}`;
    job.logs.push(job.error);
    return;
  }

  const pred = (await createRes.json()) as {
    id?: string;
    urls?: { get?: string };
    status?: string;
    output?: unknown;
  };
  const pollUrl = pred.urls?.get || `https://api.replicate.com/v1/predictions/${pred.id}`;
  job.progress = 20;
  job.logs.push(`Replicate prediction started (${pred.id ?? 'active'}) — running GPU video diffusion...`);

  for (let i = 0; i < 72; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const stRes = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!stRes.ok) continue;
    const st = (await stRes.json()) as {
      status?: string;
      output?: unknown;
      error?: string;
      logs?: string;
    };

    if (st.status === 'starting' || st.status === 'processing') {
      job.progress = Math.min(88, 28 + i * 2);
      const lastLine = st.logs?.trim().split('\n').pop();
      job.logs = [...job.logs.slice(-12), lastLine || `Replicate GPU generating video (${st.status})...`];
    } else if (st.status === 'succeeded') {
      const videoUrl = extractVideoUrlDeep(st);
      if (!videoUrl) {
        job.status = 'failed';
        job.error = 'Replicate succeeded but returned no video URL.';
        return;
      }
      job.progress = 92;
      job.logs.push('Replicate GPU finished — downloading real MP4...');
      await downloadRemoteVideo(videoUrl, job, params.rendersDir);
      return;
    } else if (st.status === 'failed' || st.status === 'canceled') {
      job.status = 'failed';
      job.error = st.error || `Replicate prediction ${st.status}.`;
      job.logs.push(job.error);
      return;
    }
  }

  job.status = 'failed';
  job.error = 'Replicate prediction timed out after 6 minutes.';
}

async function downloadRemoteVideo(url: string, job: RenderJob, rendersDir: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) {
    job.status = 'failed';
    job.error = `Failed to download generated MP4 (HTTP ${res.status}).`;
    return;
  }
  const filename = `${job.id}.mp4`;
  const dest = path.join(rendersDir, filename);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);

  job.outputUrl = `/renders/${filename}`;
  job.fileSizeBytes = buf.length;
  job.progress = 100;
  job.status = 'completed';
  job.completedAt = new Date().toISOString();
  job.logs.push(`Real AI MP4 downloaded & ready (${(buf.length / (1024 * 1024)).toFixed(2)} MB)`);
}
