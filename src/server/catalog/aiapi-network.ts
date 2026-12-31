import "server-only";

import type { ImageModelCapability } from "@/models/capabilities/types";

// Text-to-image models from https://aiapi.network/models/image. Only settings each model takes are offered.
function image(model: string, name: string, resolutions?: string[], ratios?: string[]): ImageModelCapability {
    return {
        id: "aiapi-network__" + model,
        label: name + " - AI API", family: name, variant: "AI API", group: "AI API",
        provider: "aiapi-network", provider_model_id: model, provider_mode: "image-model",
        prompt_required: true, prompt_max: 32_000, duration: false,
        aspect_ratio: ratios ? { options: ratios.map(value => [value, value]), default: [ratios[0], ratios[0]] } : false,
        resolution_variant: resolutions ? { options: resolutions, default: resolutions[0] } : false,
        size: false, negative_prompt: false, cfg_scale: false, style: false, shot_type: false,
        prompt_expansion: false, elements: false, media_slots: [], custom_fields: [],
        has_edit_variant: false, category: "Generate",
    };
}

const images = [
    image("z-image-turbo", "Z-Image Turbo"),
    image("seedream-v5-5", "Seedream V5.5", ["1K", "1.5K", "2K"]),
    image("nano-banana-pro", "Nano Banana Pro", ["1K", "2K", "4K"],
        ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]),
];

export const AIAPI_NETWORK_IMAGE_CAPABILITIES = Object.fromEntries(images.map(model => [model.id, model]));

export function getAiApiNetworkCapability(model: string) {
    return images.find(cap => cap.provider_model_id === model);
}
