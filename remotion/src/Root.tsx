import { loadFont } from "@remotion/fonts";
import { Composition, staticFile } from "remotion";
import { Ad, LOOP, MASTER } from "./Ad";

// The bundled Noto Sans from /assets, copied by scripts/video-prepare.ts.
loadFont({ family: "Noto Sans", url: staticFile("generated/NotoSans-Regular.ttf"), weight: "400" });
loadFont({ family: "Noto Sans", url: staticFile("generated/NotoSans-Bold.ttf"), weight: "700" });

export function Root() {
  return (
    <>
      <Composition id="Ad16x9" component={Ad} durationInFrames={MASTER.end} fps={30} width={1920} height={1080} defaultProps={{ timeline: MASTER }} />
      <Composition id="Ad1x1" component={Ad} durationInFrames={MASTER.end} fps={30} width={1080} height={1080} defaultProps={{ timeline: MASTER }} />
      <Composition id="Ad9x16" component={Ad} durationInFrames={MASTER.end} fps={30} width={1080} height={1920} defaultProps={{ timeline: MASTER }} />
      <Composition id="DemoLoop" component={Ad} durationInFrames={LOOP.end} fps={30} width={800} height={450} defaultProps={{ timeline: LOOP }} />
    </>
  );
}
