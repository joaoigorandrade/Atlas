// Bakes the atlas off the main thread, so releasing a drag never stalls a frame.
import {
  hachures,
  wash,
  type AtlasInput,
  type Survey,
} from "@/components/map/atlasTerrain";
import { survey } from "@/components/map/atlasSurvey";
import type { Frame } from "@/components/map/atlasTrace";
import { map, type Scheme } from "@/lib/theme";

export interface AtlasJob {
  key: string;
  input: AtlasInput;
  frame: Frame;
  scheme: Scheme;
}

/** What a bake hands back. `prov` is copied, not moved: the survey is kept. */
export interface AtlasBake extends Pick<Survey, "lines" | "spots" | "tops"> {
  key: string;
  img: ImageData;
  hachure: string;
  prov: Int16Array;
  lit: string[];
}

// The ground doesn't move when a concept is learned, only its colour does, so
// the last survey is kept and a mastery change repaints the wash alone.
let ground: { key: string; survey: Survey } | undefined;

self.onmessage = ({ data: job }: MessageEvent<AtlasJob>) => {
  const { display, ...land } = job.input;
  const key = JSON.stringify([land, job.frame]);
  if (ground?.key !== key) ground = { key, survey: survey(job.input, job.frame) };
  const s = ground.survey;
  const img = new ImageData(job.frame.w, job.frame.h);
  wash(img, s, display, map.atlas[job.scheme]);
  const bake: AtlasBake = {
    key: job.key,
    img,
    lines: s.lines,
    hachure: hachures(s, display),
    spots: s.spots,
    tops: s.tops,
    prov: s.prov,
    lit: s.lit,
  };
  self.postMessage(bake, { transfer: [img.data.buffer] });
};
