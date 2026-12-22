# GrounduP Studio preview

Visit /studio-preview for the mobile-first design exploration. The preview uses local state and does not submit campaigns or upload audio.

## Foundations

- Charcoal surfaces, warm silver text and GrounduP gold.
- Editorial type paired with compact, readable controls.
- Custom record artwork uses the existing GrounduP mark.
- shadcn/ui buttons and tabs provide interaction semantics. Studio tabs use Animate UI primitives.
- React Bits SpotlightCard adds pointer-responsive lighting to the library. React Bits CircularText rotates around the record label. Its license is included in src/components/studio/REACT_BITS_LICENSE.md.
- Motion respects reduced-motion preferences and can be switched off in Studio. Channel illustrations are decorative and paired with text labels.

## Sound selection

The live campaign builder shows an optional sound picker when a TikTok item is selected. Audio is decoded locally for waveform display and excerpt playback. The filename and time range are saved in the selected campaign item's details. The audio file stays on the device. Add a release link when the team needs access to the recording.

## Tooling

The shadcn configuration targets src/components/studio/ui. Run `npx @animate-ui/cli@latest animate all --dry-run` to inspect eligible changes before converting them.
