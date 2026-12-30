# Performance sources and changes

## Microsoft Rocketbox

**Copyright (c) 2020 Microsoft** · [MIT license and warranty disclaimer](Rocketbox-LICENSE.md) · [Upstream files at the revision used](https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets) · [Original license](https://github.com/microsoft/Microsoft-Rocketbox/blob/0943055db6ec570bcef9f2c8b41c9e5467c808f9/LICENSE.md)

[Rocketbox.csv](Rocketbox.csv) identifies the source FBX for each imported model, base skeleton and motion capture. Paths start at the repository root. The last column gives the Git blob ID at that revision. Source textures are in the corresponding model's `Textures/` folder next to `Export/`. The streamed data and mobile columns identify additional copies of the same model, rig or take.

- Maca combines `Female_Adult_04` with trousers and boots from `Female_Adult_14`. Teo combines the head and hair of `Male_Adult_02` with the body and clothing of `Male_Adult_17`. GARÚA changed shapes, materials, hair and skin colors, clothing, patches, prints, rigging and detail levels. The adult skeletons use `Female_Adult_01` and `Male_Adult_08`.
- Beagle, mestizo and terrier share `Dog_Beagle_01`. Shepherd and viringo start from `Dog_GermanShepard_01` (upstream spelling). Changes include proportions, skin weights, coats, fur and eyes.
- Motion processing includes joint reduction, retargeting, loop edits, root motion, foot placement, compression and mobile resampling. The project also created poses, transitions and animal motions. Imported source poses and body proportions remain subject to the upstream notice.

## Headphone filters

The filters in `hrir.bin` derive from the [University of York's original SADIE database](https://www.york.ac.uk/sadie-project/database_old.html), [Subject 002, Neumann KU100](https://doi.org/10.5281/zenodo.12542676). The [Resonance Audio distribution](https://github.com/resonance-audio/resonance-audio/tree/4556a46afd4ffae092aa281bfd072eb0279d3a29/third_party/SADIE_hrtf_database) supplies the same diffuse-field-compensated WAVs. GARÚA generated a grid of smoothed, minimum-phase filters with separate delays. See the [copyright, attribution and changes](SADIE-NOTICE.txt) and [Apache 2.0 license](SADIE-LICENSE.txt).

## Freesound and FSD50K

**FSD50K v1.0** by Eduardo Fonseca, Xavier Favory, Jordi Pons, Frederic Font and Xavier Serra, Music Technology Group, Universitat Pompeu Fabra. [Original dataset and documentation](https://doi.org/10.5281/zenodo.4060432) · [Dataset license notice](FSD50K-LICENSE-DATASET.txt) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Full terms](CC-BY-4.0.txt).

The data curators are Eduardo Fonseca, Xavier Favory, Jordi Pons, Mercedes Collado, Ceren Can, Rachit Gupta, Javier Arredondo, Gary Avendano and Sara Fernandez. See Fonseca et al., [*FSD50K: An Open Dataset of Human-Labeled Sound Events*](https://doi.org/10.1109/TASLP.2021.3133208), IEEE/ACM Transactions on Audio, Speech, and Language Processing 30 (2022), 829–852.

[Freesound.csv](Freesound.csv) credits 589 recording inputs. For each, FSD50K records a [CC0 1.0 dedication](https://creativecommons.org/publicdomain/zero/1.0/) by the uploader. Other recordings in the full dataset have different terms. GARÚA selected and reformatted metadata, omitted descriptions and contact details, added stable sound links, file hashes and project uses, and identified one contact-style account by its sound ID. The SHA-256 values are for the input WAV files from the [FSD50K mirror](https://huggingface.co/datasets/Fhrozen/FSD50k/tree/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips).

The recipe groups point to sound IDs in `audio/manifest.json` or to an instrument family. A group can produce several variants with different inputs. Other mixes, radio and district trips can reuse those results. GARÚA trimmed, cleaned, filtered, repitched, layered, looped or measured recordings and encoded the results as Opus or MP3. For example, the short gull in `gull_call_4.ogg`, `amb_gulls.ogg` and `sur-3.mp3` comes from [*sea gulls.wav* by Snapper4298](https://freesound.org/people/Snapper4298/sounds/166703/).

The engine synthesizer also measured the spectra of five CC0 idle recordings. It used those measurements to equalize generated engine loops. The sources are [Sevin7, 269771](https://freesound.org/s/269771/), [tberger2168, 405322](https://freesound.org/s/405322/), [GiocoSound, 401552](https://freesound.org/s/401552/), [13FPanska_Sychra_Petr, 379381](https://freesound.org/s/379381/) and [richwise, 432304](https://freesound.org/s/432304/). Two also supplied separate starter or shutdown effects listed in the CSV.

## Instrument samples

- [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) by Versilian Studios. Recorded by Sam Gossner and Simon Dalzell, with sample cutting by Elan Hickler / Soundemote. [CC0 1.0](VSCO-2-CE-LICENSE.txt). Strings, brass, woodwinds and percussion.
- [Versilian Community Sample Library](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) by Versilian Studios LLC and contributors. [CC0 1.0](VCSL-LICENSE.txt). Keyboards, wind instruments, harp, percussion, bells, vendor calls and whistles.

GARÚA selected individual notes and hits, adjusted tuning, timing and articulation, and used some to measure harmonics or model instruments. Freesound sources for accordion, combo organ, cello and nylon guitar appear in the recording table. These contributions are part of project arrangements and mixes.

## Synthetic performances

GARÚA generated dialogue and radio voices offline using [OpenBMB's VoxCPM2](https://huggingface.co/openbmb/VoxCPM2/tree/7936080b41163874f38610f46f438e2c0757f9fd). Spoken lyrics were aligned and tuned to project melodies with [WORLD](https://github.com/mmorise/World). The [model card](https://huggingface.co/openbmb/VoxCPM2/blob/7936080b41163874f38610f46f438e2c0757f9fd/README.md) identifies Apache 2.0 for the model, calls for clear labeling of AI content and warns against impersonation, fraud and disinformation. Only the finished performances are game assets. Recordings of crowd noise and nonverbal reactions have their own sources above.

Credits imply no endorsement. Copyright licenses and public domain dedications do not settle every question of privacy, publicity, trademark or other third-party rights.
