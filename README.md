# Living With Heat

This is our final project for CSE 478 (Data Visualization). We made a data story website about how summers in Phoenix have changed from 1950 to 2025. All the charts are made with D3.js (version 7).

**Team members:**

- Arjun Bharadwaj Miryala
- Sathvik Ganesh Chowdary Mandadapu
- Siva Sai Krishna Monditoka
- Venkata Harshavardhan Maddineni

## How to run the project

Our page loads data from CSV files, so it needs to run on a local server. If you just double-click `index.html`, the charts will not load.

**Option 1 (VS Code Live Server):** Open the project folder in VS Code, right-click `index.html`, and click **Open with Live Server**.

**Option 2 (Python):** Open a terminal in the project folder and run:

```
python -m http.server 8000
```

Then go to http://localhost:8000 in your browser.

You don't need to install anything. The D3 library is already in the `lib` folder.

## Our story and charts

Our story is about Phoenix getting hotter, especially at night. The website has six sections:

| Section                                | Chart type                         | What the user can do                                                                          |
| -------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Nights are warming faster than days | Line chart                         | Hover to see values for each year, and turn the lines on or off                               |
| 2. More extreme heat days              | Bar chart                          | Change the threshold with a slider, switch between highs and lows, click a bar to pick a year |
| 3. The whole summer has shifted        | Ridgeline plot                     | Switch between highs and lows, hover to see the median for each decade                        |
| 4. Comparing summer days and nights    | Connected scatterplot              | Hover over a summer, click it to open that year in the calendar                               |
| 5. Calendar view of one year           | Calendar heatmap                   | Pick a year, compare it with 1980, hover over a day                                           |
| 6. Heat Season Fingerprint             | Radial chart (our innovative view) | Press Play to animate the years, hover over a ring, click to pick a year                      |

The charts are connected. When you change the threshold, switch between highs and lows, or pick a year, the other charts update too.

## Data

We used daily weather data from NOAA's Global Historical Climatology Network–Daily (GHCN-Daily) for the Phoenix Sky Harbor Airport station (USW00023183).

Link to the data: https://www.ncei.noaa.gov/data/global-historical-climatology-network-daily/access/USW00023183.csv

We cleaned the data with a Python script (`preprocess.py`). To run it:

```
python preprocess.py path/to/USW00023183.csv
```

The script does the following:

- Keeps only the date, daily high, and daily low
- Removes values that failed NOAA's quality checks
- Converts temperatures from tenths of °C to °F
- Leaves out years with fewer than 350 days of data

It saves the cleaned data as `data/daily.csv` and `data/annual.csv`.

## Project files

- `index.html` - the main page and story text
- `style.css` - page styling
- `main.js` - code for all the D3 charts and interactions
- `data/` - cleaned data files
- `lib/d3.min.js` - D3 library
- `preprocess.py` - script we used to clean the data
