# Photos

All photos come from Wikimedia Commons. They are not covered by the MIT licence of this repo: each one keeps the licence in its row. The sizes are the 1,280 pixel versions that Commons serves, or smaller.

| File | Photo | Author | Licence | Our change |
|---|---|---|---|---|
| `photos/menu-kn.jpg` | [Food Stall on K.D.Circle Mysore.jpg](https://commons.wikimedia.org/wiki/File:Food_Stall_on_K.D.Circle_Mysore.jpg) | Prof tpms | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | none |
| `photos/road-kn.jpg` | [HSV.Rd.JPG](https://commons.wikimedia.org/wiki/File:HSV.Rd.JPG) | Rangakuvara | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | none |
| `photos/forest-kn.jpg` | [Sagara photowalk - 1416 13.JPG](https://commons.wikimedia.org/wiki/File:Sagara_photowalk_-_1416_13.JPG) | Ananth subray | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | saved again at a lower JPEG quality |
| `photos/garden-kn.jpg` | [Lalbagh Garden Banglore 25.jpg](https://commons.wikimedia.org/wiki/File:Lalbagh_Garden_Banglore_25.jpg) | PP Yoonus | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | saved again at a lower JPEG quality |
| `photos/roadwork-ta.jpg` | [Chennai Information Board.jpg](https://commons.wikimedia.org/wiki/File:Chennai_Information_Board.jpg) | Christydivya | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | none |
| `photos/bus-stand-ta.jpg` | [மதுரை பெரியார் பேருந்து நிலையம்(MaduraiPeriyarBusStand).jpg](https://commons.wikimedia.org/wiki/File:%E0%AE%AE%E0%AE%A4%E0%AF%81%E0%AE%B0%E0%AF%88_%E0%AE%AA%E0%AF%86%E0%AE%B0%E0%AE%BF%E0%AE%AF%E0%AE%BE%E0%AE%B0%E0%AF%8D_%E0%AE%AA%E0%AF%87%E0%AE%B0%E0%AF%81%E0%AE%A8%E0%AF%8D%E0%AE%A4%E0%AF%81_%E0%AE%A8%E0%AE%BF%E0%AE%B2%E0%AF%88%E0%AE%AF%E0%AE%AE%E0%AF%8D(MaduraiPeriyarBusStand).jpg) | BalaramanL | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | saved again at a lower JPEG quality |
| `photos/auto-ta.jpg` | [Auto with warning.JPG](https://commons.wikimedia.org/wiki/File:Auto_with_warning.JPG) | Leninltk wiki | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | none |
| `photos/sweets-hi.jpg` | [Ghantewala in Chandni Chowk, Delhi.jpg](https://commons.wikimedia.org/wiki/File:Ghantewala_in_Chandni_Chowk,_Delhi.jpg) | Ekabhishek | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | cut to the sign, so that no face is in it |
| `photos/train-hi.jpg` | [12121 M.P. Sampark Kranti Express.jpg](https://commons.wikimedia.org/wiki/File:12121_M.P._Sampark_Kranti_Express.jpg) | Superfast1111 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | none |
| `photos/toilet-hi.jpg` | [Indian toilet signage.jpg](https://commons.wikimedia.org/wiki/File:Indian_toilet_signage.jpg) | User:psubhashish | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | saved again at a lower JPEG quality |

## The other files

- `readings.json`: the words on each photo (`truth`), and what Document AI answered on 3 separate runs on 25 Dec 2026, with its confidence for each line. The truth was written down from the photos by the AI agent that built this crate, before it scored the readings. For the menu, the English column was the check. **No native speaker has checked it.** Lines that nobody can read were left out: the faded top line of `forest-kn`, small painted words over it, and the advertisements in `bus-stand-ta`.
- `answers/`: real answers of the Sarvam APIs, which the tests replay. Ids of requests and positions on the photo were taken out.
