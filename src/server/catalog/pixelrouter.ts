import "server-only";

import type { ImageModelCapability, ModelCapabilities } from "@/models/capabilities/types";

// Reviewed generation modes from https://pixelrouter.ai/v1/models. The free
// quote validates the combination and current provider availability at run time.
function base(type: "image" | "video", model: string, name: string, resolutions: string[]): ModelCapabilities {
    const image = type === "image";
    const ratios = image ? ["1:1", "16:9", "9:16"] : ["16:9", "9:16", "1:1"];
    return {
        id: "pixelrouter__" + (model === "auto" ? "auto_" + type : model.replaceAll("/", "__")),
        label: name + " - Pixel Router", family: name, variant: "Pixel Router", group: "Pixel Router",
        provider: "pixelrouter", provider_model_id: model, provider_mode: image ? "image-model" : "video",
        prompt_required: true, prompt_max: 2000, duration: false,
        aspect_ratio: { options: ratios.map(value => [value, value]), default: [ratios[0], ratios[0]] },
        resolution_variant: { options: resolutions, default: resolutions[0] },
        size: false, negative_prompt: false, cfg_scale: false, style: false, shot_type: false,
        prompt_expansion: false, elements: false, media_slots: [],
        custom_fields: [
            { id: "max_cost", label: "Maximum cost (USD)", type: "number", required: true,
                minimum: 0.01, maximum: 100, step: 0.01, default: image ? 0.25 : 2 },
            { id: "auto_fallback", label: "Allow one backup provider", type: "checkbox", default: false,
                description: "On confirmed failure, retry the same model within the cap. Inputs may be stored encrypted for up to 90 minutes." },
        ],
    };
}

function image(model: string, name: string, resolutions: string[], references: number): ImageModelCapability {
    const caps = base("image", model, name, resolutions);
    if (references) caps.media_slots.push({
        id: "reference_images", kind: "image", label: "Reference images", multiple: true, max_count: references,
    });
    return { ...caps, has_edit_variant: false, category: references ? "Generate / Edit" : "Generate" };
}

function video(model: string, name: string, resolutions: string[], durations: number[], frames: number) {
    const caps = base("video", model, name, resolutions);
    caps.duration = { options: durations.map(String), default: "5" };
    if (frames) caps.media_slots.push({ id: "first_frame", label: "First frame", kind: "image" });
    if (frames === 2) caps.media_slots.push({ id: "last_frame", label: "Last frame", kind: "image" });
    return caps;
}

const images = [
    image("auto", "Auto Image", ["1k", "2k", "4k"], 3),
    image("bytedance/seedream-5-5", "Seedream 5.5", ["2k", "1k", "1.5k", "3k"], 10),
    image("bytedance/seedream-5", "Seedream 5", ["2k", "1k", "1.5k"], 10),
    image("alibaba/qwen-image-2-1", "Qwen Image 2.1", ["2k", "1k", "1.5k"], 10),
    image("bytedance/seedream-4", "Seedream 4.5", ["2k", "4k"], 14),
    image("minimax/minimax-h3-image", "H3 Image", ["2k", "1k", "1.5k", "3k", "4k"], 9),
    image("google/google-nano-banana", "Nano Banana Pro", ["2k", "1k", "4k"], 14),
    image("flux/flux-3-image-klein", "FLUX 3 Image Klein", ["1k", "1.5k", "2k", "4k"], 10),
    image("pruna/p-image", "P-Image", ["1k"], 0),
    image("flux/flux-3-1-image", "FLUX 3.1 Image", ["2k", "1k", "1.5k", "2.5k", "3.5k", "4k"], 10),
    image("alibaba/wan-2.7-image", "WAN 2.7 Image", ["2k", "1k"], 9),
    image("alibaba/qwen-image-2-0", "Qwen Image 2.0", ["2k", "1k"], 3),
    image("google/nano-banana-3", "Nano Banana 3", ["2k", "1k", "4k", "8k"], 14),
    image("meta/muse-image-2", "Muse Image 2", ["1k", "2k"], 10),
];
const videos = [
    video("auto", "Auto Video", ["720p", "480p", "1080p"], [5, 8, 10, 15], 2),
    video("minimax/minimax-h3-turbo", "H3 Turbo", ["720p", "480p", "2k"], [5, 6, 8, 10, 12, 15], 2),
    video("alibaba/wan-3-0-video", "WAN 3.0", ["720p", "480p", "1080p", "2k", "4k"], [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30], 2),
    video("flux/flux-3-1-video", "FLUX 3.1 Video", ["720p", "1080p", "2k", "4k"], [5, 6, 8, 10, 12, 15, 20], 1),
    video("alibaba/happywan-video", "HappyWan", ["720p", "480p", "1080p"], [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45], 2),
    video("kling/kling-4-5-preview", "Kling 4.5 Preview", ["1080p"], [3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45], 2),
    video("bytedance/seedance-2-5", "Seedance 2.5", ["720p", "480p", "1080p", "4k"], [4, 5, 6, 8, 10, 12, 15, 20, 30], 2),
    video("bytedance/seedance-2-6", "Seedance 2.6", ["720p", "1080p", "4k"], [4, 5, 6, 8, 10, 12, 15, 20, 30], 2),
    video("bytedance/seedance-2-6-flash", "Seedance 2.6 Flash", ["720p", "1080p"], [4, 5, 6, 8, 10, 12, 15, 20, 30], 0),
    video("sandai/magi-2", "MAGI-2", ["1080p"], [4, 5, 6, 8, 10, 12, 15, 20, 30], 2),
    video("pixverse/pixverse-v7", "PixVerse V7", ["720p", "480p", "1080p", "2k"], [3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60], 1),
    video("meta/muse-video-2", "Muse Video 2", ["720p"], [4, 5, 6, 8, 10, 12, 15, 20, 30], 1),
];

export const PIXELROUTER_IMAGE_CAPABILITIES = Object.fromEntries(images.map(model => [model.id, model]));
export const PIXELROUTER_VIDEO_CAPABILITIES = Object.fromEntries(videos.map(model => [model.id, model]));

export function getPixelRouterCapability(model: string, type: "image" | "video") {
    return (type === "image" ? images : videos).find(cap => cap.provider_model_id === model);
}
