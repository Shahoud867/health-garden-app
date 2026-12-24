# Data notices and attribution

Health Garden's food, recipe and exercise reference data is built from the sources below. The same attribution is shown in the app on the Legal screen.

- **Open Food Facts.** Packaged-food data is from Open Food Facts (https://world.openfoodfacts.org) and is made available under the Open Database Licence (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/. Individual contents of the database are under the Database Contents Licence. The packaged-food rows in `0022_reference_data.sql` (`source_tier = 'product_label'`) are a derivative database and are offered under the ODbL as well.
- **Indian Nutrient Databank (INDB).** Jaacks L.M. et al., Indian Nutrient Databank, https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-. CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. We selected rows, converted portions and excluded non-halal items. INDB recipe steps are not copied.
- **USDA FoodData Central.** U.S. Department of Agriculture, Agricultural Research Service, FoodData Central, SR Legacy (2018) and FNDDS 2021–2023, https://fdc.nal.usda.gov. Public domain (CC0 1.0).
- **Pakistani dishes, laboratory values.** Khan I., Yasmeen F., Ahmad J., Abdullah A., Din Z., Iqbal Z., Iqbal M. "Developing a meal-planning exchange list for commonly consumed Pakistani dishes." _Progress in Nutrition_. Measured values are cited with the source.
- **Food Composition Table for Pakistan (Revised 2001).** Prepared by Prof. Dr. Tajammal Hussain, Department of Agricultural Chemistry, NWFP Agricultural University Peshawar, with UNICEF Islamabad. Values were read from a community transcription (https://github.com/Faraz739/Food_Composition_Table). Only the published numbers are used.
- **Food prices.** Pakistan Bureau of Statistics, Weekly Sensitive Price Indicator (SPI), week ended 17 December 2026, national average prices, https://www.pbs.gov.pk. Recipe costs are estimates from these prices and change week to week.
- **Exercise MET values.** Herrmann S.D., Willis E.A., Ainsworth B.E., et al. "2024 Adult Compendium of Physical Activities: A third update of the energy costs of human activities." _Journal of Sport and Health Science_, 2024. https://pacompendium.com/

The recipe method text in `data/pipeline/hgdata/recipes_pk.py` was written for this project. No recipe instructions were copied from any website or book.

Nutrition values are estimates for everyday tracking, not medical advice.
