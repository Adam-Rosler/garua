# Your first side story

A curiosity, a choice and a short walk are enough. In **Radio Bigotes** a cat has already recorded its half of a show. You need to go get the other half. You can change the story in one JSON file.

## Write a mission on the map

Open the [postcard studio](https://garua-lima.pages.dev/?taller=1&lang=en) or [your local copy](http://127.0.0.1:5199/?taller=1&lang=en). Start from Radio Bigotes or choose **+ New**.

1. Pick a starting point, describe the situation and write the question. A star marks where the player starts.
2. Choose **Path A**. Set a destination, a choice the player can make, the action to perform there and the ending. Repeat for **Path B**. Use **+** to add up to two more paths.
3. Switch between **EN / ES** for each language. **Copy to Spanish** or **Copiar al inglés** fills only blank fields on the selected page. The map shows straight-line distances.
4. Click **Read postcard** to check the choices on any screen. On a desktop browser with WebGPU, **Play in Lima** starts a rehearsal in the 3D game. Finish the errand or press **F8** to return to the studio. The rehearsal uses temporary save slots.
5. **Download JSON** saves one story to your device. **Open file** imports it again. Only your last complete draft is kept in this tab. Save the download before closing the tab or changing devices.

To bundle your story with a fork, copy the downloaded file over an empty [postcards.json](src/game/live/postcards.json) or append its single object to the existing list. Run the test below with the path numbers you used, starting at zero. The editor works locally. It never submits your draft or changes the official game.

## Try the same landmark in two maps

In the studio, pick Kennedy, Huaca Pucllana, La Marina lighthouse or Virgen Milagrosa church. The **Tiny Lima ↗** link opens that spot on the independent pixel-art map. The map receives a public place name as a URL fragment. Your drafts, character, coordinates and invite code stay in the game.

To link back to the editor, use one of these routes. They start *The last print*, a short story with three destinations. A saved draft in that tab comes first. Open a new tab to try the example without changing your work.

- [Parque Kennedy](https://garua-lima.pages.dev/?taller=1&lang=en&lugar=parque-john-f-kennedy)
- [Huaca Pucllana](https://garua-lima.pages.dev/?taller=1&lang=en&lugar=huaca-pucllana)
- [Faro de la Marina](https://garua-lima.pages.dev/?taller=1&lang=en&lugar=faro-de-la-marina)
- [Iglesia Matriz Virgen Milagrosa](https://garua-lima.pages.dev/?taller=1&lang=en&lugar=iglesia-matriz-virgen-milagrosa)

## Play the example

After [installing the game](README.md#run-it), stop the dev server and run these from the project root.

```sh
npm run example
node tests/game/run.mjs acts.test.ts postal --answers=0,1
npm run dev
```

The installer copies [the example](examples/kennedy.json) into [postcards.json](src/game/live/postcards.json) only if the existing list is empty. The second command runs a bot through each answer. Open the **desktop** version on a WebGPU browser, enter the city, pause and choose the stories menu. Look under **Postales** or **Postcards**. Pick the story and follow the marker. Once you choose your ending, reach the destination and hold the indicated interaction button.

## Change the story

Edit [src/game/live/postcards.json](src/game/live/postcards.json). Keep the outer `[ ]` and put a comma between stories. Use double quotes, with no trailing commas. Here is a complete replacement.

```json
[
  {
    "id": "al_aire",
    "title": { "es": "Al aire", "en": "On air" },
    "description": {
      "es": "Tienes un micro y cinco minutos de radio.",
      "en": "One mic. Five minutes of airtime."
    },
    "start": "kennedy",
    "question": {
      "es": "¿Dónde grabamos?",
      "en": "Where should we record?"
    },
    "options": [
      {
        "text": { "es": "Junto al faro", "en": "By the lighthouse" },
        "place": "faro_kerb",
        "goal": { "es": "Graba el viento del malecón", "en": "Record the wind on the cliff" },
        "ending": {
          "es": "Hasta la señora del quiosco pidió que repitas el silbido.",
          "en": "Even the woman at the newsstand asked for that whistle again."
        }
      },
      {
        "text": { "es": "En el parque", "en": "In the park" },
        "place": "kennedy",
        "goal": { "es": "Dale el micro al público", "en": "Hand the mic to the crowd" },
        "ending": {
          "es": "¡Un aplauso para la plaza! Ya tienes programa los domingos.",
          "en": "The square goes wild. Sundays are yours now."
        }
      }
    ]
  }
]
```

- Choose a unique `id` of at most 36 lower-case letters, digits and underscores. The first character must be a letter. Saves track it as `postal_` plus your ID. Keep it stable when translating.
- For `start` and each `place` pick a key with a position in [places.json](src/game/story/places.json). Try the walk in both directions. Keep locations public.
- Supply two to four choices and both `es` and `en` for every text field. Each branch has one destination, a hold interaction and a closing message. For four answers, run the bot with `--answers=0,1,2,3`.
- Restart Vite and refresh after editing. Set the file back to `[]` to remove the stories. Changes stay in your copy. The lighter edition has its own stories and controls.

[postcards.ts](src/game/live/postcards.ts) reads the list, validates it and registers the start points. For characters, props or a camera move follow [the live activity catalog](src/game/live/catalog.ts) into a TypeScript activity. Use the script lifetime to clean up anything you spawn, including when the player skips or retries.

## Try a visual change

Change the first hex color in `liveries` in [moto.ts](src/trips/moto.ts) to `0x00a58b`. Start [Los Olivos](http://127.0.0.1:5199/?trip=olivos&lang=en) on your local server and turn the camera. The game reads that paint when it builds the mototaxi. The pre-rendered route cover stays the same.

If you edit an installed asset, keep a separate copy of your work. [The pack tools](tools/open/README.md) verify stock files and expect the original checksums. Check [the credits](README.md) before sharing your version.

