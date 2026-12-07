// PurpleOS interface languages. English is the source; any visible English text that has an
// entry here is swapped for the chosen language as soon as it appears on screen.
// Order of every entry: [Español, Русский, Українська, Беларуская, Deutsch, हिन्दी]
export const LANGUAGES = [
  ['en', 'English'], ['es', 'Español'], ['ru', 'Русский'], ['uk', 'Українська'], ['be', 'Беларуская'], ['de', 'Deutsch'], ['hi', 'हिन्दी'],
];
const ORDER = ['es', 'ru', 'uk', 'be', 'de', 'hi'];
export const LOCALES = { en: 'en-GB', es: 'es-ES', ru: 'ru-RU', uk: 'uk-UA', be: 'be-BY', de: 'de-DE', hi: 'hi-IN' };

const D = {
  // ---- navigation & chrome
  Home: ['Inicio', 'Главная', 'Головна', 'Галоўная', 'Start', 'होम'],
  Library: ['Biblioteca', 'Библиотека', 'Бібліотека', 'Бібліятэка', 'Bibliothek', 'लाइब्रेरी'],
  Games: ['Juegos', 'Игры', 'Ігри', 'Гульні', 'Spiele', 'गेम्स'],
  Chess: ['Ajedrez', 'Шахматы', 'Шахи', 'Шахматы', 'Schach', 'शतरंज'],
  Poker: ['Póker', 'Покер', 'Покер', 'Покер', 'Poker', 'पोकर'],
  Running: ['En ejecución', 'Запущено', 'Запущено', 'Запушчана', 'Aktiv', 'चल रहे'],
  Settings: ['Ajustes', 'Настройки', 'Налаштування', 'Налады', 'Einstellungen', 'सेटिंग्स'],
  Discord: ['Discord', 'Discord', 'Discord', 'Discord', 'Discord', 'Discord'],
  'Exit PurpleOS': ['Salir de PurpleOS', 'Выйти из PurpleOS', 'Вийти з PurpleOS', 'Выйсці з PurpleOS', 'PurpleOS beenden', 'PurpleOS से बाहर निकलें'],
  'Exit PurpleOS safely': ['Salir de PurpleOS de forma segura', 'Безопасно выйти из PurpleOS', 'Безпечно вийти з PurpleOS', 'Бяспечна выйсці з PurpleOS', 'PurpleOS sicher beenden', 'PurpleOS से सुरक्षित बाहर निकलें'],
  'Search your apps…': ['Busca tus apps…', 'Поиск приложений…', 'Пошук застосунків…', 'Пошук праграм…', 'Apps durchsuchen…', 'अपने ऐप खोजें…'],
  'Search apps': ['Buscar apps', 'Поиск приложений', 'Пошук застосунків', 'Пошук праграм', 'Apps suchen', 'ऐप खोजें'],
  'Rescan installed apps': ['Volver a buscar apps instaladas', 'Пересканировать приложения', 'Пересканувати застосунки', 'Перасканаваць праграмы', 'Installierte Apps neu suchen', 'इंस्टॉल ऐप फिर से स्कैन करें'],
  Minimize: ['Minimizar', 'Свернуть', 'Згорнути', 'Згарнуць', 'Minimieren', 'छोटा करें'],
  Maximize: ['Maximizar', 'Развернуть', 'Розгорнути', 'Разгарнуць', 'Maximieren', 'बड़ा करें'],
  'Hide PurpleOS Hub (taskbar keeps running)': ['Ocultar PurpleOS Hub (la barra sigue activa)', 'Скрыть PurpleOS Hub (таскбар продолжит работать)', 'Сховати PurpleOS Hub (панель працює далі)', 'Схаваць PurpleOS Hub (панэль працуе далей)', 'PurpleOS Hub ausblenden (Taskleiste läuft weiter)', 'PurpleOS Hub छिपाएँ (टास्कबार चलता रहेगा)'],
  // ---- home
  'Read-only detection': ['Detección de solo lectura', 'Только чтение', 'Лише читання', 'Толькі чытанне', 'Nur lesende Erkennung', 'केवल पढ़ने वाली पहचान'],
  'Apps in library': ['Apps en la biblioteca', 'Приложений в библиотеке', 'Застосунків у бібліотеці', 'Праграм у бібліятэцы', 'Apps in der Bibliothek', 'लाइब्रेरी में ऐप'],
  'Open windows': ['Ventanas abiertas', 'Открытые окна', 'Відкриті вікна', 'Адкрытыя вокны', 'Offene Fenster', 'खुली विंडो'],
  Favorites: ['Favoritos', 'Избранное', 'Обране', 'Абранае', 'Favoriten', 'पसंदीदा'],
  'Discord status': ['Estado de Discord', 'Статус Discord', 'Статус Discord', 'Статус Discord', 'Discord-Status', 'Discord स्थिति'],
  'Featured apps': ['Apps destacadas', 'Популярные приложения', 'Популярні застосунки', 'Папулярныя праграмы', 'Empfohlene Apps', 'प्रमुख ऐप'],
  'Right-click any app for more options': ['Clic derecho en una app para más opciones', 'Правый клик по приложению — больше действий', 'Правий клік — більше дій', 'Правы клік — больш дзеянняў', 'Rechtsklick für mehr Optionen', 'अधिक विकल्पों के लिए राइट-क्लिक करें'],
  'No favorites yet — click the ☆ on any app in the Library.': ['Aún no hay favoritos: pulsa ☆ en cualquier app de la Biblioteca.', 'Избранного пока нет — нажмите ☆ у приложения в Библиотеке.', 'Обраного ще немає — натисніть ☆ біля застосунку в Бібліотеці.', 'Абранага пакуль няма — націсніце ☆ каля праграмы ў Бібліятэцы.', 'Noch keine Favoriten – klicke in der Bibliothek auf ☆.', 'अभी कोई पसंदीदा नहीं — लाइब्रेरी में किसी ऐप पर ☆ दबाएँ।'],
  'Open Library': ['Abrir biblioteca', 'Открыть библиотеку', 'Відкрити бібліотеку', 'Адкрыць бібліятэку', 'Bibliothek öffnen', 'लाइब्रेरी खोलें'],
  'Not installed': ['No instalado', 'Не установлено', 'Не встановлено', 'Не ўсталявана', 'Nicht installiert', 'इंस्टॉल नहीं'],
  'Removed from library': ['Quitado de la biblioteca', 'Убрано из библиотеки', 'Прибрано з бібліотеки', 'Прыбрана з бібліятэкі', 'Aus Bibliothek entfernt', 'लाइब्रेरी से हटाया गया'],
  Weather: ['Tiempo', 'Погода', 'Погода', 'Надвор\'е', 'Wetter', 'मौसम'],
  // ---- buttons
  Open: ['Abrir', 'Открыть', 'Відкрити', 'Адкрыць', 'Öffnen', 'खोलें'],
  Switch: ['Cambiar', 'Перейти', 'Перейти', 'Перайсці', 'Wechseln', 'स्विच करें'],
  Play: ['Jugar', 'Играть', 'Грати', 'Гуляць', 'Spielen', 'खेलें'],
  Show: ['Mostrar', 'Показать', 'Показати', 'Паказаць', 'Anzeigen', 'दिखाएँ'],
  Close: ['Cerrar', 'Закрыть', 'Закрити', 'Закрыць', 'Schließen', 'बंद करें'],
  Cancel: ['Cancelar', 'Отмена', 'Скасувати', 'Адмена', 'Abbrechen', 'रद्द करें'],
  Add: ['Añadir', 'Добавить', 'Додати', 'Дадаць', 'Hinzufügen', 'जोड़ें'],
  Save: ['Guardar', 'Сохранить', 'Зберегти', 'Захаваць', 'Speichern', 'सहेजें'],
  Back: ['Atrás', 'Назад', 'Назад', 'Назад', 'Zurück', 'वापस'],
  Refresh: ['Actualizar', 'Обновить', 'Оновити', 'Абнавіць', 'Aktualisieren', 'रीफ़्रेश'],
  Restore: ['Restaurar', 'Восстановить', 'Відновити', 'Аднавіць', 'Wiederherstellen', 'पुनर्स्थापित करें'],
  More: ['Más', 'Ещё', 'Більше', 'Яшчэ', 'Mehr', 'और'],
  Details: ['Detalles', 'Подробнее', 'Докладніше', 'Падрабязней', 'Details', 'विवरण'],
  'Add folder': ['Añadir carpeta', 'Добавить папку', 'Додати теку', 'Дадаць папку', 'Ordner hinzufügen', 'फ़ोल्डर जोड़ें'],
  'Add app': ['Añadir app', 'Добавить приложение', 'Додати застосунок', 'Дадаць праграму', 'App hinzufügen', 'ऐप जोड़ें'],
  'Add app (.exe / .lnk)': ['Añadir app (.exe / .lnk)', 'Добавить приложение (.exe / .lnk)', 'Додати застосунок (.exe / .lnk)', 'Дадаць праграму (.exe / .lnk)', 'App hinzufügen (.exe / .lnk)', 'ऐप जोड़ें (.exe / .lnk)'],
  'Rescan now': ['Volver a buscar', 'Пересканировать', 'Пересканувати', 'Перасканаваць', 'Jetzt neu suchen', 'अभी स्कैन करें'],
  'Scan again': ['Buscar de nuevo', 'Искать снова', 'Шукати знову', 'Шукаць зноў', 'Erneut suchen', 'फिर से स्कैन करें'],
  All: ['Todo', 'Все', 'Усі', 'Усе', 'Alle', 'सभी'],
  Credits: ['Créditos', 'Авторы', 'Автори', 'Аўтары', 'Mitwirkende', 'श्रेय'],
  // ---- library menu
  'Open new instance': ['Abrir otra instancia', 'Открыть ещё одно окно', 'Відкрити ще одне вікно', 'Адкрыць яшчэ адно акно', 'Neue Instanz öffnen', 'नया इंस्टेंस खोलें'],
  'Minimize windows': ['Minimizar ventanas', 'Свернуть окна', 'Згорнути вікна', 'Згарнуць вокны', 'Fenster minimieren', 'विंडो छोटा करें'],
  'Add to Favorites': ['Añadir a favoritos', 'В избранное', 'До обраного', 'У абранае', 'Zu Favoriten', 'पसंदीदा में जोड़ें'],
  'Remove from Favorites': ['Quitar de favoritos', 'Убрать из избранного', 'Прибрати з обраного', 'Прыбраць з абранага', 'Aus Favoriten entfernen', 'पसंदीदा से हटाएँ'],
  'Pin to taskbar': ['Anclar a la barra de tareas', 'Закрепить на таскбаре', 'Закріпити на панелі', 'Замацаваць на панэлі', 'An Taskleiste anheften', 'टास्कबार पर पिन करें'],
  'Unpin from taskbar': ['Desanclar de la barra', 'Открепить от таскбара', 'Відкріпити від панелі', 'Адмацаваць ад панэлі', 'Von Taskleiste lösen', 'टास्कबार से अनपिन करें'],
  'Open file location': ['Abrir ubicación del archivo', 'Расположение файла', 'Розташування файлу', 'Размяшчэнне файла', 'Dateispeicherort öffnen', 'फ़ाइल का स्थान खोलें'],
  'Remove from PurpleOS library': ['Quitar de la biblioteca de PurpleOS', 'Убрать из библиотеки PurpleOS', 'Прибрати з бібліотеки PurpleOS', 'Прыбраць з бібліятэкі PurpleOS', 'Aus PurpleOS-Bibliothek entfernen', 'PurpleOS लाइब्रेरी से हटाएँ'],
  'Install path': ['Ruta de instalación', 'Путь установки', 'Шлях встановлення', 'Шлях усталявання', 'Installationspfad', 'इंस्टॉल पथ'],
  Executable: ['Ejecutable', 'Исполняемый файл', 'Виконуваний файл', 'Выконвальны файл', 'Programmdatei', 'एक्ज़िक्यूटेबल'],
  'Launch method': ['Método de inicio', 'Способ запуска', 'Спосіб запуску', 'Спосаб запуску', 'Startmethode', 'लॉन्च तरीका'],
  'Launch target': ['Destino de inicio', 'Цель запуска', 'Ціль запуску', 'Мэта запуску', 'Startziel', 'लॉन्च लक्ष्य'],
  'Detected via': ['Detectado mediante', 'Найдено через', 'Знайдено через', 'Знойдзена праз', 'Erkannt über', 'इसके ज़रिए पहचाना'],
  // ---- running
  'Running in the background': ['En segundo plano', 'Работают в фоне', 'Працюють у фоні', 'Працуюць у фоне', 'Im Hintergrund', 'बैकग्राउंड में चल रहे'],
  'Apps running in the background': ['Apps en segundo plano', 'Приложения в фоне', 'Застосунки у фоні', 'Праграмы ў фоне', 'Apps im Hintergrund', 'बैकग्राउंड में चल रहे ऐप'],
  'Updates automatically · click to switch': ['Se actualiza solo · clic para cambiar', 'Обновляется само · клик — перейти', 'Оновлюється саме · клік — перейти', 'Абнаўляецца само · клік — перайсці', 'Aktualisiert sich selbst · Klick zum Wechseln', 'अपने-आप अपडेट · स्विच करने के लिए क्लिक'],
  'No application windows are open.': ['No hay ventanas abiertas.', 'Нет открытых окон.', 'Немає відкритих вікон.', 'Няма адкрытых вокнаў.', 'Keine Fenster geöffnet.', 'कोई विंडो खुली नहीं है।'],
  'No background apps from your library.': ['No hay apps de tu biblioteca en segundo plano.', 'В фоне нет приложений из библиотеки.', 'У фоні немає застосунків з бібліотеки.', 'У фоне няма праграм з бібліятэкі.', 'Keine Bibliotheks-Apps im Hintergrund.', 'आपकी लाइब्रेरी का कोई ऐप बैकग्राउंड में नहीं।'],
  'No library apps are running without a window.': ['Ninguna app de la biblioteca se ejecuta sin ventana.', 'Нет приложений, работающих без окна.', 'Немає застосунків, що працюють без вікна.', 'Няма праграм, якія працуюць без акна.', 'Keine Bibliotheks-Apps ohne Fenster aktiv.', 'बिना विंडो के कोई ऐप नहीं चल रहा।'],
  'Library apps with no visible window (e.g. in the system tray)': ['Apps sin ventana visible (p. ej. en la bandeja)', 'Приложения без окна (например, в трее)', 'Застосунки без вікна (напр. у треї)', 'Праграмы без акна (напр. у трэі)', 'Apps ohne sichtbares Fenster (z. B. im Infobereich)', 'बिना विंडो वाले ऐप (जैसे सिस्टम ट्रे में)'],
  'Switch to this window': ['Cambiar a esta ventana', 'Перейти к окну', 'Перейти до вікна', 'Перайсці да акна', 'Zu diesem Fenster wechseln', 'इस विंडो पर जाएँ'],
  'Close window (the app may ask to save)': ['Cerrar ventana (la app puede pedir guardar)', 'Закрыть окно (приложение может спросить о сохранении)', 'Закрити вікно (застосунок може запитати про збереження)', 'Закрыць акно (праграма можа спытаць пра захаванне)', 'Fenster schließen (App fragt evtl. nach Speichern)', 'विंडो बंद करें (ऐप सेव करने को पूछ सकता है)'],
  'Ask the app to show its window': ['Pedir a la app que muestre su ventana', 'Попросить приложение показать окно', 'Попросити застосунок показати вікно', 'Папрасіць праграму паказаць акно', 'App bitten, ihr Fenster zu zeigen', 'ऐप से उसकी विंडो दिखाने को कहें'],
  'All running apps': ['Todas las apps abiertas', 'Все запущенные', 'Усі запущені', 'Усе запушчаныя', 'Alle aktiven Apps', 'सभी चल रहे ऐप'],
  Active: ['Activa', 'Активно', 'Активне', 'Актыўна', 'Aktiv', 'सक्रिय'],
  Minimized: ['Minimizada', 'Свёрнуто', 'Згорнуто', 'Згорнута', 'Minimiert', 'छोटा किया'],
  'Not running': ['No se ejecuta', 'Не запущено', 'Не запущено', 'Не запушчана', 'Nicht aktiv', 'नहीं चल रहा'],
  // ---- games
  'Steam games': ['Juegos de Steam', 'Игры Steam', 'Ігри Steam', 'Гульні Steam', 'Steam-Spiele', 'Steam गेम्स'],
  'No installed Steam games were found.': ['No se encontraron juegos de Steam instalados.', 'Установленные игры Steam не найдены.', 'Встановлених ігор Steam не знайдено.', 'Усталяваных гульняў Steam не знойдзена.', 'Keine installierten Steam-Spiele gefunden.', 'कोई इंस्टॉल Steam गेम नहीं मिला।'],
  Playing: ['Jugando', 'Идёт игра', 'Грається', 'Ідзе гульня', 'Läuft', 'खेल रहे'],
  // ---- settings
  'Application detection': ['Detección de apps', 'Поиск приложений', 'Пошук застосунків', 'Пошук праграм', 'App-Erkennung', 'ऐप पहचान'],
  'Registered Start apps': ['Apps registradas en Inicio', 'Приложения в меню Пуск', 'Застосунки в меню Пуск', 'Праграмы ў меню Пуск', 'Registrierte Start-Apps', 'स्टार्ट में पंजीकृत ऐप'],
  'Start Menu & Desktop shortcuts': ['Accesos del menú Inicio y escritorio', 'Ярлыки Пуска и рабочего стола', 'Ярлики Пуску та робочого столу', 'Ярлыкі Пуску і працоўнага стала', 'Startmenü- und Desktop-Verknüpfungen', 'स्टार्ट मेन्यू और डेस्कटॉप शॉर्टकट'],
  'Installed packages (Appx)': ['Paquetes instalados (Appx)', 'Установленные пакеты (Appx)', 'Встановлені пакети (Appx)', 'Усталяваныя пакеты (Appx)', 'Installierte Pakete (Appx)', 'इंस्टॉल पैकेज (Appx)'],
  'Installed programs info': ['Programas instalados', 'Установленные программы', 'Встановлені програми', 'Усталяваныя праграмы', 'Installierte Programme', 'इंस्टॉल प्रोग्राम'],
  'App Paths / execution aliases': ['App Paths / alias de ejecución', 'App Paths / псевдонимы запуска', 'App Paths / псевдоніми запуску', 'App Paths / псеўданімы запуску', 'App Paths / Ausführungsaliase', 'App Paths / निष्पादन उपनाम'],
  'Installed Steam games': ['Juegos de Steam instalados', 'Установленные игры Steam', 'Встановлені ігри Steam', 'Усталяваныя гульні Steam', 'Installierte Steam-Spiele', 'इंस्टॉल Steam गेम्स'],
  'Verified apps': ['Apps verificadas', 'Проверенные приложения', 'Перевірені застосунки', 'Правераныя праграмы', 'Geprüfte Apps', 'सत्यापित ऐप'],
  'Last scan': ['Último análisis', 'Последний поиск', 'Останній пошук', 'Апошні пошук', 'Letzte Suche', 'अंतिम स्कैन'],
  'Your app folders': ['Tus carpetas de apps', 'Ваши папки с приложениями', 'Ваші теки із застосунками', 'Вашы папкі з праграмамі', 'Deine App-Ordner', 'आपके ऐप फ़ोल्डर'],
  'Taskbar & appearance': ['Barra de tareas y apariencia', 'Таскбар и внешний вид', 'Панель і вигляд', 'Панэль і выгляд', 'Taskleiste & Aussehen', 'टास्कबार और रूप'],
  'PurpleOS taskbar': ['Barra de tareas de PurpleOS', 'Таскбар PurpleOS', 'Панель PurpleOS', 'Панэль PurpleOS', 'PurpleOS-Taskleiste', 'PurpleOS टास्कबार'],
  'Center taskbar icons': ['Centrar iconos de la barra', 'Значки по центру', 'Значки по центру', 'Значкі па цэнтры', 'Taskleisten-Symbole zentrieren', 'टास्कबार आइकन बीच में'],
  'Cover the Windows taskbar': ['Cubrir la barra de Windows', 'Накрыть таскбар Windows', 'Накрити панель Windows', 'Накрыць панэль Windows', 'Windows-Taskleiste überdecken', 'Windows टास्कबार को ढकें'],
  'Reserve screen space': ['Reservar espacio en pantalla', 'Резервировать место на экране', 'Резервувати місце на екрані', 'Рэзерваваць месца на экране', 'Bildschirmplatz reservieren', 'स्क्रीन पर जगह आरक्षित करें'],
  'Glass blur behind taskbar': ['Desenfoque bajo la barra', 'Размытие под таскбаром', 'Розмиття під панеллю', 'Размыццё пад панэллю', 'Glas-Unschärfe hinter Taskleiste', 'टास्कबार के पीछे ब्लर'],
  'Open the Hub when PurpleOS starts': ['Abrir el Hub al iniciar PurpleOS', 'Открывать Hub при запуске PurpleOS', 'Відкривати Hub під час запуску', 'Адкрываць Hub пры запуску', 'Hub beim Start von PurpleOS öffnen', 'PurpleOS शुरू होने पर Hub खोलें'],
  Colour: ['Color', 'Цвет', 'Колір', 'Колер', 'Farbe', 'रंग'],
  'Re-tints the whole PurpleOS interface: Hub, taskbar, menus, widgets.': ['Cambia el color de toda la interfaz: Hub, barra, menús y widgets.', 'Перекрашивает весь интерфейс: Hub, таскбар, меню, виджеты.', 'Перефарбовує весь інтерфейс: Hub, панель, меню, віджети.', 'Перафарбоўвае ўвесь інтэрфейс: Hub, панэль, меню, віджэты.', 'Färbt die ganze Oberfläche ein: Hub, Taskleiste, Menüs, Widgets.', 'पूरे इंटरफ़ेस का रंग बदलता है: Hub, टास्कबार, मेन्यू, विजेट।'],
  'Colours you pick with + are saved here. Right-click a saved colour to delete it.': ['Los colores que elijas con + se guardan aquí. Clic derecho para borrar.', 'Цвета, выбранные через +, сохраняются здесь. Правый клик — удалить.', 'Кольори, вибрані через +, зберігаються тут. Правий клік — видалити.', 'Колеры, выбраныя праз +, захоўваюцца тут. Правы клік — выдаліць.', 'Mit + gewählte Farben werden hier gespeichert. Rechtsklick zum Löschen.', '+ से चुने रंग यहाँ सहेजे जाते हैं। हटाने के लिए राइट-क्लिक करें।'],
  'Pick and save your own colour': ['Elige y guarda tu color', 'Выбрать и сохранить свой цвет', 'Вибрати й зберегти свій колір', 'Выбраць і захаваць свой колер', 'Eigene Farbe wählen und speichern', 'अपना रंग चुनें और सहेजें'],
  'Chess board': ['Tablero de ajedrez', 'Шахматная доска', 'Шахова дошка', 'Шахматная дошка', 'Schachbrett', 'शतरंज बोर्ड'],
  'Your own colours': ['Tus propios colores', 'Свои цвета', 'Власні кольори', 'Свае колеры', 'Eigene Farben', 'अपने रंग'],
  'Light and dark squares. "Save" keeps them in the list above.': ['Casillas claras y oscuras. «Guardar» las añade a la lista.', 'Светлые и тёмные клетки. «Сохранить» добавит их в список выше.', 'Світлі й темні клітинки. «Зберегти» додасть їх до списку.', 'Светлыя і цёмныя клеткі. «Захаваць» дадасць іх у спіс.', 'Helle und dunkle Felder. „Speichern“ fügt sie oben hinzu.', 'हल्के और गहरे खाने। "सहेजें" उन्हें ऊपर की सूची में रखता है।'],
  'Light squares': ['Casillas claras', 'Светлые клетки', 'Світлі клітинки', 'Светлыя клеткі', 'Helle Felder', 'हल्के खाने'],
  'Dark squares': ['Casillas oscuras', 'Тёмные клетки', 'Темні клітинки', 'Цёмныя клеткі', 'Dunkle Felder', 'गहरे खाने'],
  Clock: ['Reloj', 'Часы', 'Годинник', 'Гадзіннік', 'Uhr', 'घड़ी'],
  'Time zone': ['Zona horaria', 'Часовой пояс', 'Часовий пояс', 'Часавы пояс', 'Zeitzone', 'समय क्षेत्र'],
  'Time format': ['Formato de hora', 'Формат времени', 'Формат часу', 'Фармат часу', 'Zeitformat', 'समय प्रारूप'],
  '24-hour': ['24 horas', '24 часа', '24 години', '24 гадзіны', '24 Stunden', '24-घंटे'],
  '12-hour': ['12 horas', '12 часов', '12 годин', '12 гадзін', '12 Stunden', '12-घंटे'],
  'Show seconds on the taskbar': ['Mostrar segundos en la barra', 'Показывать секунды на таскбаре', 'Показувати секунди на панелі', 'Паказваць секунды на панэлі', 'Sekunden in der Taskleiste', 'टास्कबार पर सेकंड दिखाएँ'],
  Preview: ['Vista previa', 'Пример', 'Приклад', 'Прыклад', 'Vorschau', 'पूर्वावलोकन'],
  'Effects & widgets': ['Efectos y widgets', 'Эффекты и виджеты', 'Ефекти та віджети', 'Эфекты і віджэты', 'Effekte & Widgets', 'इफ़ेक्ट और विजेट'],
  'Show FPS counter': ['Mostrar contador de FPS', 'Показывать FPS', 'Показувати FPS', 'Паказваць FPS', 'FPS-Zähler anzeigen', 'FPS काउंटर दिखाएँ'],
  'Win key opens PurpleOS search': ['La tecla Win abre la búsqueda de PurpleOS', 'Клавиша Win открывает поиск PurpleOS', 'Клавіша Win відкриває пошук PurpleOS', 'Клавіша Win адкрывае пошук PurpleOS', 'Win-Taste öffnet die PurpleOS-Suche', 'Win कुंजी PurpleOS खोज खोलती है'],
  'Tap Win for PurpleOS search. Hold Win for 3 seconds to open the normal Windows Start menu. Win+D, Win+E and other shortcuts keep working.': ['Pulsa Win para buscar en PurpleOS. Mantén Win 3 segundos para el menú Inicio de Windows. Win+D, Win+E y demás atajos siguen funcionando.', 'Нажмите Win — откроется поиск PurpleOS. Удерживайте Win 3 секунды — откроется обычный Пуск Windows. Win+D, Win+E и другие сочетания работают.', 'Натисніть Win — відкриється пошук PurpleOS. Утримуйте Win 3 секунди — звичайний Пуск Windows. Win+D, Win+E та інші сполучення працюють.', 'Націсніце Win — адкрыецца пошук PurpleOS. Утрымлівайце Win 3 секунды — звычайны Пуск Windows. Win+D, Win+E і іншыя спалучэнні працуюць.', 'Win tippen = PurpleOS-Suche. Win 3 Sekunden halten = normales Windows-Startmenü. Win+D, Win+E usw. funktionieren weiter.', 'PurpleOS खोज के लिए Win दबाएँ। Windows स्टार्ट मेन्यू के लिए Win को 3 सेकंड दबाए रखें। Win+D, Win+E आदि शॉर्टकट काम करते रहेंगे।'],
  'macOS-style minimize animation': ['Animación de minimizar estilo macOS', 'Анимация сворачивания как в macOS', 'Анімація згортання як у macOS', 'Анімацыя згортвання як у macOS', 'Minimieren-Animation wie macOS', 'macOS जैसा मिनिमाइज़ एनिमेशन'],
  'Windows fly into their taskbar icon when minimized and back out when restored.': ['Las ventanas vuelan a su icono al minimizarse.', 'Окна втягиваются в свой значок на таскбаре при сворачивании.', 'Вікна втягуються у свій значок на панелі під час згортання.', 'Вокны ўцягваюцца ў свой значок на панэлі пры згортванні.', 'Fenster fliegen beim Minimieren in ihr Taskleistensymbol.', 'मिनिमाइज़ होने पर विंडो अपने टास्कबार आइकन में चली जाती हैं।'],
  'Music player widget': ['Widget de música', 'Виджет плеера', 'Віджет плеєра', 'Віджэт плэера', 'Musik-Widget', 'म्यूज़िक प्लेयर विजेट'],
  'Appears bottom-right while Spotify or Yandex Music is open.': ['Aparece abajo a la derecha con Spotify o Yandex Music abiertos.', 'Появляется справа внизу, когда открыт Spotify или Яндекс Музыка.', 'З\'являється праворуч унизу, коли відкрито Spotify або Яндекс Музику.', 'З\'яўляецца справа ўнізе, калі адкрыты Spotify або Яндэкс Музыка.', 'Erscheint unten rechts, wenn Spotify oder Yandex Music offen ist.', 'Spotify या Yandex Music खुला होने पर नीचे-दाएँ दिखता है।'],
  'PurpleOS folders': ['Carpetas de PurpleOS', 'Папки PurpleOS', 'Теки PurpleOS', 'Папкі PurpleOS', 'PurpleOS-Ordner', 'PurpleOS फ़ोल्डर'],
  'Program folder': ['Carpeta del programa', 'Папка программы', 'Тека програми', 'Папка праграмы', 'Programmordner', 'प्रोग्राम फ़ोल्डर'],
  'Where PurpleOS itself is installed.': ['Donde está instalado PurpleOS.', 'Где установлен сам PurpleOS.', 'Де встановлено PurpleOS.', 'Дзе ўсталяваны PurpleOS.', 'Wo PurpleOS installiert ist.', 'जहाँ PurpleOS इंस्टॉल है।'],
  'Settings & cache folder': ['Carpeta de ajustes y caché', 'Папка настроек и кэша', 'Тека налаштувань і кешу', 'Папка налад і кэша', 'Einstellungs- & Cache-Ordner', 'सेटिंग्स और कैश फ़ोल्डर'],
  'Your PurpleOS settings, app list and icon cache.': ['Tus ajustes, lista de apps y caché de iconos.', 'Ваши настройки, список приложений и кэш значков.', 'Ваші налаштування, список застосунків і кеш значків.', 'Вашы налады, спіс праграм і кэш значкоў.', 'Deine Einstellungen, App-Liste und Symbol-Cache.', 'आपकी सेटिंग्स, ऐप सूची और आइकन कैश।'],
  Notifications: ['Notificaciones', 'Уведомления', 'Сповіщення', 'Апавяшчэнні', 'Benachrichtigungen', 'सूचनाएँ'],
  'Windows notifications': ['Notificaciones de Windows', 'Уведомления Windows', 'Сповіщення Windows', 'Апавяшчэнні Windows', 'Windows-Benachrichtigungen', 'Windows सूचनाएँ'],
  'Discord started / closed': ['Discord abierto / cerrado', 'Discord запущен / закрыт', 'Discord запущено / закрито', 'Discord запушчаны / закрыты', 'Discord gestartet / beendet', 'Discord शुरू / बंद'],
  'Pinned apps started / closed': ['Apps ancladas abiertas / cerradas', 'Закреплённые приложения запущены / закрыты', 'Закріплені застосунки запущено / закрито', 'Замацаваныя праграмы запушчаны / закрыты', 'Angeheftete Apps gestartet / beendet', 'पिन ऐप शुरू / बंद'],
  'Turn off': ['Desactivar', 'Выключить', 'Вимкнути', 'Выключыць', 'Ausschalten', 'बंद करें'],
  'Allow…': ['Permitir…', 'Разрешить…', 'Дозволити…', 'Дазволіць…', 'Erlauben…', 'अनुमति दें…'],
  'Nothing removed.': ['Nada quitado.', 'Ничего не убрано.', 'Нічого не прибрано.', 'Нічога не прыбрана.', 'Nichts entfernt.', 'कुछ नहीं हटाया।'],
  'About PurpleOS': ['Acerca de PurpleOS', 'О PurpleOS', 'Про PurpleOS', 'Пра PurpleOS', 'Über PurpleOS', 'PurpleOS के बारे में'],
  Version: ['Versión', 'Версия', 'Версія', 'Версія', 'Version', 'संस्करण'],
  System: ['Sistema', 'Система', 'Система', 'Сістэма', 'System', 'सिस्टम'],
  Shortcuts: ['Atajos', 'Сочетания клавиш', 'Сполучення клавіш', 'Спалучэнні клавіш', 'Tastenkürzel', 'शॉर्टकट'],
  'PurpleOS runs alongside Windows Explorer and never replaces it, edits system files, or changes installed apps.': ['PurpleOS funciona junto al Explorador de Windows: no lo reemplaza, no edita archivos del sistema ni cambia apps.', 'PurpleOS работает рядом с Проводником Windows: не заменяет его, не меняет системные файлы и приложения.', 'PurpleOS працює поряд із Провідником Windows: не замінює його, не змінює системні файли та застосунки.', 'PurpleOS працуе побач з Правадніком Windows: не замяняе яго, не мяняе сістэмныя файлы і праграмы.', 'PurpleOS läuft neben dem Windows-Explorer, ersetzt ihn nie und ändert keine System-Dateien oder Apps.', 'PurpleOS Windows Explorer के साथ चलता है, उसे नहीं बदलता, न सिस्टम फ़ाइलें या ऐप बदलता है।'],
  Language: ['Idioma', 'Язык', 'Мова', 'Мова', 'Sprache', 'भाषा'],
  'Interface language': ['Idioma de la interfaz', 'Язык интерфейса', 'Мова інтерфейсу', 'Мова інтэрфейсу', 'Sprache der Oberfläche', 'इंटरफ़ेस की भाषा'],
  // ---- taskbar & flyouts
  'Start (Ctrl+Alt+P)': ['Inicio (Ctrl+Alt+P)', 'Пуск (Ctrl+Alt+P)', 'Пуск (Ctrl+Alt+P)', 'Пуск (Ctrl+Alt+P)', 'Start (Strg+Alt+P)', 'स्टार्ट (Ctrl+Alt+P)'],
  Calendar: ['Calendario', 'Календарь', 'Календар', 'Каляндар', 'Kalender', 'कैलेंडर'],
  'Open PurpleOS': ['Abrir PurpleOS', 'Открыть PurpleOS', 'Відкрити PurpleOS', 'Адкрыць PurpleOS', 'PurpleOS öffnen', 'PurpleOS खोलें'],
  'CPU usage': ['Uso de CPU', 'Загрузка ЦП', 'Завантаження ЦП', 'Загрузка ЦП', 'CPU-Auslastung', 'CPU उपयोग'],
  'Memory usage': ['Uso de memoria', 'Память', 'Пам\'ять', 'Памяць', 'Speicherauslastung', 'मेमोरी उपयोग'],
  Connected: ['Conectado', 'Подключено', 'Під\'єднано', 'Падключана', 'Verbunden', 'कनेक्टेड'],
  'No network': ['Sin red', 'Нет сети', 'Немає мережі', 'Няма сеткі', 'Kein Netzwerk', 'नेटवर्क नहीं'],
  'Pinned & favorites': ['Anclados y favoritos', 'Закреплённые и избранное', 'Закріплені й обране', 'Замацаваныя і абранае', 'Angeheftet & Favoriten', 'पिन और पसंदीदा'],
  'All apps in library ›': ['Todas las apps ›', 'Все приложения ›', 'Усі застосунки ›', 'Усе праграмы ›', 'Alle Apps ›', 'सभी ऐप ›'],
  'Pin apps or add favorites in the library.': ['Ancla apps o añade favoritos en la biblioteca.', 'Закрепите приложения или добавьте избранное в библиотеке.', 'Закріпіть застосунки або додайте обране в бібліотеці.', 'Замацуйце праграмы або дадайце абранае ў бібліятэцы.', 'Hefte Apps an oder füge Favoriten hinzu.', 'लाइब्रेरी में ऐप पिन करें या पसंदीदा जोड़ें।'],
  'PurpleOS Hub': ['PurpleOS Hub', 'PurpleOS Hub', 'PurpleOS Hub', 'PurpleOS Hub', 'PurpleOS Hub', 'PurpleOS Hub'],
  'PurpleOS settings': ['Ajustes de PurpleOS', 'Настройки PurpleOS', 'Налаштування PurpleOS', 'Налады PurpleOS', 'PurpleOS-Einstellungen', 'PurpleOS सेटिंग्स'],
  'Clear all': ['Borrar todo', 'Очистить всё', 'Очистити все', 'Ачысціць усё', 'Alle löschen', 'सब साफ़ करें'],
  "You're all caught up": ['Estás al día', 'Новых уведомлений нет', 'Нових сповіщень немає', 'Новых апавяшчэнняў няма', 'Alles erledigt', 'आप पूरी तरह अपडेट हैं'],
  'Rescan apps': ['Buscar apps', 'Пересканировать', 'Пересканувати', 'Перасканаваць', 'Apps neu suchen', 'ऐप स्कैन करें'],
  'Win toasts on': ['Avisos de Windows activos', 'Уведомления Windows вкл.', 'Сповіщення Windows увімк.', 'Апавяшчэнні Windows укл.', 'Windows-Hinweise an', 'Windows सूचना चालू'],
  'Win toasts off': ['Avisos de Windows inactivos', 'Уведомления Windows выкл.', 'Сповіщення Windows вимк.', 'Апавяшчэнні Windows выкл.', 'Windows-Hinweise aus', 'Windows सूचना बंद'],
  Exit: ['Salir', 'Выход', 'Вихід', 'Выхад', 'Beenden', 'बाहर निकलें'],
  Processor: ['Procesador', 'Процессор', 'Процесор', 'Працэсар', 'Prozessor', 'प्रोसेसर'],
  Memory: ['Memoria', 'Память', 'Пам\'ять', 'Памяць', 'Speicher', 'मेमोरी'],
  Network: ['Red', 'Сеть', 'Мережа', 'Сетка', 'Netzwerk', 'नेटवर्क'],
  Sound: ['Sonido', 'Звук', 'Звук', 'Гук', 'Sound', 'ध्वनि'],
  Display: ['Pantalla', 'Экран', 'Екран', 'Экран', 'Anzeige', 'डिस्प्ले'],
  'Align icons to the left': ['Alinear iconos a la izquierda', 'Значки слева', 'Значки ліворуч', 'Значкі злева', 'Symbole links ausrichten', 'आइकन बाईं ओर'],
  'Task Manager': ['Administrador de tareas', 'Диспетчер задач', 'Диспетчер завдань', 'Дыспетчар задач', 'Task-Manager', 'टास्क मैनेजर'],
  'Turn off PurpleOS taskbar': ['Desactivar la barra de PurpleOS', 'Выключить таскбар PurpleOS', 'Вимкнути панель PurpleOS', 'Выключыць панэль PurpleOS', 'PurpleOS-Taskleiste ausschalten', 'PurpleOS टास्कबार बंद करें'],
  'Minimize all windows': ['Minimizar todas las ventanas', 'Свернуть все окна', 'Згорнути всі вікна', 'Згарнуць усе вокны', 'Alle Fenster minimieren', 'सभी विंडो छोटा करें'],
  'Close window': ['Cerrar ventana', 'Закрыть окно', 'Закрити вікно', 'Закрыць акно', 'Fenster schließen', 'विंडो बंद करें'],
  'Close all windows': ['Cerrar todas las ventanas', 'Закрыть все окна', 'Закрити всі вікна', 'Закрыць усе вокны', 'Alle Fenster schließen', 'सभी विंडो बंद करें'],
  // ---- weather
  'Hourly forecast': ['Previsión por horas', 'Прогноз по часам', 'Погодинний прогноз', 'Пагадзінны прагноз', 'Stündliche Vorhersage', 'घंटेवार पूर्वानुमान'],
  '7-day forecast': ['Previsión a 7 días', 'Прогноз на 7 дней', 'Прогноз на 7 днів', 'Прагноз на 7 дзён', '7-Tage-Vorhersage', '7-दिन का पूर्वानुमान'],
  Locations: ['Ubicaciones', 'Города', 'Міста', 'Гарады', 'Orte', 'स्थान'],
  'Shown on taskbar': ['En la barra de tareas', 'На таскбаре', 'На панелі', 'На панэлі', 'In der Taskleiste', 'टास्कबार पर'],
  'Add a city': ['Añadir ciudad', 'Добавить город', 'Додати місто', 'Дадаць горад', 'Stadt hinzufügen', 'शहर जोड़ें'],
  'City or town…': ['Ciudad o pueblo…', 'Город…', 'Місто…', 'Горад…', 'Stadt oder Ort…', 'शहर या कस्बा…'],
  'Type a city name, e.g. Kazan, London, Tokyo': ['Escribe una ciudad, p. ej. Madrid, Londres, Tokio', 'Введите город, например Казань, Лондон, Токио', 'Введіть місто, напр. Київ, Лондон, Токіо', 'Увядзіце горад, напр. Мінск, Лондан, Токіа', 'Stadt eingeben, z. B. Berlin, London, Tokio', 'शहर का नाम लिखें, जैसे दिल्ली, लंदन, टोक्यो'],
  'Searching…': ['Buscando…', 'Поиск…', 'Пошук…', 'Пошук…', 'Suche…', 'खोज रहे हैं…'],
  Added: ['Añadida', 'Добавлен', 'Додано', 'Дададзены', 'Hinzugefügt', 'जोड़ा गया'],
  'No cities yet': ['Aún no hay ciudades', 'Городов пока нет', 'Міст поки немає', 'Гарадоў пакуль няма', 'Noch keine Orte', 'अभी कोई शहर नहीं'],
  Today: ['Hoy', 'Сегодня', 'Сьогодні', 'Сёння', 'Heute', 'आज'],
  Now: ['Ahora', 'Сейчас', 'Зараз', 'Цяпер', 'Jetzt', 'अभी'],
  Clear: ['Despejado', 'Ясно', 'Ясно', 'Ясна', 'Klar', 'साफ़'],
  'Clear night': ['Noche despejada', 'Ясная ночь', 'Ясна ніч', 'Ясная ноч', 'Klare Nacht', 'साफ़ रात'],
  'Partly cloudy': ['Parcialmente nublado', 'Переменная облачность', 'Мінлива хмарність', 'Пераменная воблачнасць', 'Teilweise bewölkt', 'आंशिक बादल'],
  Cloudy: ['Nublado', 'Облачно', 'Хмарно', 'Воблачна', 'Bewölkt', 'बादल'],
  Fog: ['Niebla', 'Туман', 'Туман', 'Туман', 'Nebel', 'कोहरा'],
  Drizzle: ['Llovizna', 'Морось', 'Мряка', 'Імжа', 'Nieselregen', 'बूंदाबांदी'],
  Rain: ['Lluvia', 'Дождь', 'Дощ', 'Дождж', 'Regen', 'बारिश'],
  Showers: ['Chubascos', 'Ливни', 'Зливи', 'Ліўні', 'Schauer', 'बौछारें'],
  Snow: ['Nieve', 'Снег', 'Сніг', 'Снег', 'Schnee', 'बर्फ़'],
  Thunderstorm: ['Tormenta', 'Гроза', 'Гроза', 'Навальніца', 'Gewitter', 'आंधी-तूफ़ान'],
  // ---- music player
  Collapse: ['Contraer', 'Свернуть', 'Згорнути', 'Згарнуць', 'Einklappen', 'समेटें'],
  Previous: ['Anterior', 'Назад', 'Попередній', 'Папярэдні', 'Zurück', 'पिछला'],
  Next: ['Siguiente', 'Далее', 'Наступний', 'Наступны', 'Weiter', 'अगला'],
  'Press play to start the music': ['Pulsa play para empezar', 'Нажмите ▶, чтобы включить музыку', 'Натисніть ▶, щоб увімкнути музику', 'Націсніце ▶, каб уключыць музыку', 'Drücke Play für Musik', 'संगीत शुरू करने के लिए प्ले दबाएँ'],
  'Nothing playing': ['No se reproduce nada', 'Ничего не играет', 'Нічого не грає', 'Нічога не грае', 'Nichts läuft', 'कुछ नहीं बज रहा'],
  Pause: ['Pausa', 'Пауза', 'Пауза', 'Паўза', 'Pause', 'रोकें'],
  // ---- chess
  Install: ['Instalar', 'Скачать', 'Завантажити', 'Спампаваць', 'Installieren', 'इंस्टॉल करें'],
  'Not installed ': ['No instalado', 'Не установлено', 'Не встановлено', 'Не ўсталявана', 'Nicht installiert', 'इंस्टॉल नहीं'],
  'Steam is opening the install window…': ['Steam está abriendo la ventana de instalación…', 'Steam открывает окно установки…', 'Steam відкриває вікно встановлення…', 'Steam адкрывае акно ўсталявання…', 'Steam öffnet das Installationsfenster…', 'Steam इंस्टॉल विंडो खोल रहा है…'],
  'Opens PurpleOS automatically when you sign in to your PC (Task Manager → Startup shows it too).': ['Abre PurpleOS al iniciar sesión (también aparece en el Administrador de tareas → Inicio).', 'PurpleOS откроется сам при входе в Windows (видно в Диспетчере задач → Автозагрузка).', 'PurpleOS відкриється сам під час входу в Windows (видно в Диспетчері завдань → Автозавантаження).', 'PurpleOS адкрыецца сам пры ўваходзе ў Windows (бачна ў Дыспетчары задач → Аўтазагрузка).', 'Öffnet PurpleOS bei der Anmeldung (auch im Task-Manager → Autostart).', 'PC में साइन इन करते ही PurpleOS खुलेगा (टास्क मैनेजर → स्टार्टअप में भी दिखता है)।'],
  'Moves, captures and checks in Chess; cards and chips in Poker.': ['Jugadas, capturas y jaques en ajedrez; cartas y fichas en póker.', 'Ходы, взятия и шахи в шахматах; карты и фишки в покере.', 'Ходи, взяття та шахи в шахах; карти й фішки в покері.', 'Хады, узяцці і шахі ў шахматах; карты і фішкі ў покеры.', 'Züge, Schläge und Schach; Karten und Chips beim Poker.', 'शतरंज में चालें और शह; पोकर में कार्ड और चिप्स।'],
  'Sound on': ['Sonido activado', 'Звук включён', 'Звук увімкнено', 'Гук уключаны', 'Ton an', 'ध्वनि चालू'],
  'Sound off': ['Sonido desactivado', 'Звук выключен', 'Звук вимкнено', 'Гук выключаны', 'Ton aus', 'ध्वनि बंद'],
  'Game sounds': ['Sonidos de juego', 'Звуки в играх', 'Звуки в іграх', 'Гукі ў гульнях', 'Spielsounds', 'गेम ध्वनियाँ'],
  'Start PurpleOS with Windows': ['Iniciar PurpleOS con Windows', 'Запускать PurpleOS вместе с Windows', 'Запускати PurpleOS разом з Windows', 'Запускаць PurpleOS разам з Windows', 'PurpleOS mit Windows starten', 'Windows के साथ PurpleOS शुरू करें'],
  'Close app': ['Cerrar la app', 'Закрыть приложение', 'Закрити застосунок', 'Закрыць праграму', 'App schließen', 'ऐप बंद करें'],
  'Closing…': ['Cerrando…', 'Закрываю…', 'Закриваю…', 'Закрываю…', 'Wird geschlossen…', 'बंद हो रहा है…'],
  'Force closing…': ['Forzando cierre…', 'Принудительно закрываю…', 'Примусово закриваю…', 'Прымусова закрываю…', 'Wird erzwungen geschlossen…', 'ज़बरदस्ती बंद हो रहा है…'],
  'Force close': ['Forzar cierre', 'Закрыть принудительно', 'Закрити примусово', 'Закрыць прымусова', 'Erzwingen', 'ज़बरदस्ती बंद करें'],
  'Your turn': ['Tu turno', 'Ваш ход', 'Ваш хід', 'Ваш ход', 'Du bist dran', 'आपकी बारी'],
  'Uninstall…': ['Desinstalar…', 'Удалить с компьютера…', 'Видалити з комп’ютера…', 'Выдаліць з камп’ютара…', 'Deinstallieren…', 'अनइंस्टॉल करें…'],
  'Uninstall (Steam)…': ['Desinstalar (Steam)…', 'Удалить (через Steam)…', 'Видалити (через Steam)…', 'Выдаліць (праз Steam)…', 'Deinstallieren (Steam)…', 'अनइंस्टॉल करें (Steam)…'],
  'Uninstall in Windows Settings…': ['Desinstalar en Configuración…', 'Удалить в Параметрах Windows…', 'Видалити в Параметрах Windows…', 'Выдаліць у Параметрах Windows…', 'In Windows-Einstellungen deinstallieren…', 'Windows सेटिंग्स में अनइंस्टॉल करें…'],
  Uninstall: ['Desinstalar', 'Удалить', 'Видалити', 'Выдаліць', 'Deinstallieren', 'अनइंस्टॉल'],
  'Loading…': ['Cargando…', 'Загрузка…', 'Завантаження…', 'Загрузка…', 'Wird geladen…', 'लोड हो रहा है…'],
  'No news found for this city right now.': ['Ahora no hay noticias de esta ciudad.', 'Сейчас новостей по этому городу нет.', 'Зараз новин про це місто немає.', 'Зараз навін пра гэты горад няма.', 'Gerade keine Nachrichten für diese Stadt.', 'अभी इस शहर की कोई ख़बर नहीं।'],
  'City news': ['Noticias de la ciudad', 'Новости города', 'Новини міста', 'Навіны горада', 'Stadtnachrichten', 'शहर की ख़बरें'],
  'Your move': ['Tu turno', 'Ваш ход', 'Ваш хід', 'Ваш ход', 'Du bist am Zug', 'आपकी चाल'],
  'Opponent to move': ['Mueve el rival', 'Ход соперника', 'Хід суперника', 'Ход суперніка', 'Gegner am Zug', 'प्रतिद्वंद्वी की चाल'],
  'Check!': ['¡Jaque!', 'Шах!', 'Шах!', 'Шах!', 'Schach!', 'शह!'],
  Checkmate: ['Jaque mate', 'Мат', 'Мат', 'Мат', 'Schachmatt', 'शह और मात'],
  'Stockfish wins': ['gana Stockfish', 'победил Stockfish', 'переміг Stockfish', 'перамог Stockfish', 'Stockfish gewinnt', 'Stockfish जीता'],
  'You win!': ['¡Has ganado!', 'вы победили!', 'ви перемогли!', 'вы перамаглі!', 'Du gewinnst!', 'आप जीत गए!'],
  'Stalemate — draw': ['Ahogado: tablas', 'Пат — ничья', 'Пат — нічия', 'Пат — нічыя', 'Patt – Remis', 'स्टेलमेट — ड्रॉ'],
  'Draw — insufficient material': ['Tablas: material insuficiente', 'Ничья — недостаточно фигур', 'Нічия — недостатньо фігур', 'Нічыя — недастаткова фігур', 'Remis – zu wenig Material', 'ड्रॉ — अपर्याप्त मोहरे'],
  'Draw — threefold repetition': ['Tablas: triple repetición', 'Ничья — троекратное повторение', 'Нічия — триразове повторення', 'Нічыя — трохразовае паўтарэнне', 'Remis – dreifache Wiederholung', 'ड्रॉ — तीन बार दोहराव'],
  'Draw (50-move rule)': ['Tablas (regla de 50 movimientos)', 'Ничья (правило 50 ходов)', 'Нічия (правило 50 ходів)', 'Нічыя (правіла 50 хадоў)', 'Remis (50-Züge-Regel)', 'ड्रॉ (50-चाल नियम)'],
  'Stockfish is thinking…': ['Stockfish está pensando…', 'Stockfish думает…', 'Stockfish думає…', 'Stockfish думае…', 'Stockfish denkt nach…', 'Stockfish सोच रहा है…'],
  'No moves yet': ['Aún no hay jugadas', 'Ходов пока нет', 'Ходів поки немає', 'Хадоў пакуль няма', 'Noch keine Züge', 'अभी कोई चाल नहीं'],
  Level: ['Nivel', 'Уровень', 'Рівень', 'Узровень', 'Stufe', 'स्तर'],
  'New game as White': ['Nueva partida con blancas', 'Новая игра за белых', 'Нова гра за білих', 'Новая гульня за белых', 'Neues Spiel als Weiß', 'सफ़ेद से नया खेल'],
  'as Black': ['con negras', 'за чёрных', 'за чорних', 'за чорных', 'als Schwarz', 'काले से'],
  Undo: ['Deshacer', 'Отменить ход', 'Скасувати хід', 'Адмяніць ход', 'Rückgängig', 'वापस लें'],
  Flip: ['Girar', 'Перевернуть', 'Перевернути', 'Перавярнуць', 'Drehen', 'पलटें'],
  Hint: ['Pista', 'Подсказка', 'Підказка', 'Падказка', 'Tipp', 'संकेत'],
  'Promote to': ['Promocionar a', 'Превратить в', 'Перетворити на', 'Ператварыць у', 'Umwandeln in', 'इसमें बदलें'],
  'Choose Stockfish…': ['Elegir Stockfish…', 'Выбрать Stockfish…', 'Вибрати Stockfish…', 'Выбраць Stockfish…', 'Stockfish wählen…', 'Stockfish चुनें…'],
  'Built-in engine (Stockfish not found)': ['Motor integrado (Stockfish no encontrado)', 'Встроенный движок (Stockfish не найден)', 'Вбудований рушій (Stockfish не знайдено)', 'Убудаваны рухавік (Stockfish не знойдзены)', 'Eingebaute Engine (Stockfish fehlt)', 'बिल्ट-इन इंजन (Stockfish नहीं मिला)'],
  Beginner: ['Principiante', 'Новичок', 'Новачок', 'Пачатковец', 'Anfänger', 'शुरुआती'],
  Casual: ['Casual', 'Любитель', 'Аматор', 'Аматар', 'Gelegenheit', 'सामान्य'],
  Club: ['Club', 'Клубный', 'Клубний', 'Клубны', 'Verein', 'क्लब'],
  Intermediate: ['Intermedio', 'Средний', 'Середній', 'Сярэдні', 'Mittel', 'मध्यम'],
  Advanced: ['Avanzado', 'Продвинутый', 'Просунутий', 'Прасунуты', 'Fortgeschritten', 'उन्नत'],
  Expert: ['Experto', 'Эксперт', 'Експерт', 'Эксперт', 'Experte', 'विशेषज्ञ'],
  Master: ['Maestro', 'Мастер', 'Майстер', 'Майстар', 'Meister', 'मास्टर'],
  Grandmaster: ['Gran maestro', 'Гроссмейстер', 'Гросмейстер', 'Грасмайстар', 'Großmeister', 'ग्रैंडमास्टर'],
  // ---- poker
  "Texas Hold'em": ["Texas Hold'em", 'Техасский холдем', 'Техаський холдем', 'Тэхаскі холдэм', "Texas Hold'em", "टेक्सस होल्ड'एम"],
  Blinds: ['Ciegas', 'Блайнды', 'Блайнди', 'Блайнды', 'Blinds', 'ब्लाइंड्स'],
  Hand: ['Mano', 'Раздача', 'Роздача', 'Раздача', 'Hand', 'हैंड'],
  Pot: ['Bote', 'Банк', 'Банк', 'Банк', 'Pot', 'पॉट'],
  pot: ['bote', 'банка', 'банку', 'банка', 'Pot', 'पॉट'],
  Fold: ['Retirarse', 'Пас', 'Пас', 'Пас', 'Passen', 'फ़ोल्ड'],
  Check: ['Pasar', 'Чек', 'Чек', 'Чэк', 'Checken', 'चेक'],
  Call: ['Igualar', 'Колл', 'Колл', 'Кол', 'Mitgehen', 'कॉल'],
  'Raise to': ['Subir a', 'Рейз до', 'Рейз до', 'Рэйз да', 'Erhöhen auf', 'तक बढ़ाएँ'],
  'All-in': ['All-in', 'Олл-ин', 'Олл-ін', 'Ол-ін', 'All-in', 'ऑल-इन'],
  'Next hand': ['Siguiente mano', 'Следующая раздача', 'Наступна роздача', 'Наступная раздача', 'Nächste Hand', 'अगला हैंड'],
  'New game': ['Nueva partida', 'Новая игра', 'Нова гра', 'Новая гульня', 'Neues Spiel', 'नया खेल'],
  'is thinking…': ['está pensando…', 'думает…', 'думає…', 'думае…', 'denkt nach…', 'सोच रहा है…'],
  'You are out of chips.': ['Te has quedado sin fichas.', 'У вас закончились фишки.', 'У вас закінчилися фішки.', 'У вас скончыліся фішкі.', 'Du hast keine Chips mehr.', 'आपके चिप्स ख़त्म हो गए।'],
  'Start again with': ['Empezar de nuevo con', 'Начать заново с', 'Почати знову з', 'Пачаць нанова з', 'Neu starten mit', 'फिर से शुरू करें'],
  You: ['Tú', 'Вы', 'Ви', 'Вы', 'Du', 'आप'],
  chips: ['fichas', 'фишек', 'фішок', 'фішак', 'Chips', 'चिप्स'],
  Out: ['Fuera', 'Выбыл', 'Вибув', 'Выбыў', 'Raus', 'बाहर'],
  Preflop: ['Preflop', 'Префлоп', 'Префлоп', 'Прэфлоп', 'Preflop', 'प्रीफ़्लॉप'],
  Flop: ['Flop', 'Флоп', 'Флоп', 'Флоп', 'Flop', 'फ़्लॉप'],
  Turn: ['Turn', 'Тёрн', 'Терн', 'Цёрн', 'Turn', 'टर्न'],
  River: ['River', 'Ривер', 'Рівер', 'Рывер', 'River', 'रिवर'],
  'High card': ['Carta alta', 'Старшая карта', 'Старша карта', 'Старэйшая карта', 'Höchste Karte', 'हाई कार्ड'],
  Pair: ['Pareja', 'Пара', 'Пара', 'Пара', 'Paar', 'जोड़ी'],
  'Two pair': ['Doble pareja', 'Две пары', 'Дві пари', 'Дзве пары', 'Zwei Paare', 'दो जोड़ी'],
  'Three of a kind': ['Trío', 'Сет', 'Трійка', 'Тройка', 'Drilling', 'तीन एक जैसे'],
  Straight: ['Escalera', 'Стрит', 'Стріт', 'Стрыт', 'Straße', 'स्ट्रेट'],
  Flush: ['Color', 'Флеш', 'Флеш', 'Флэш', 'Flush', 'फ़्लश'],
  'Full house': ['Full', 'Фулл-хаус', 'Фул-хаус', 'Фул-хаўс', 'Full House', 'फ़ुल हाउस'],
  'Four of a kind': ['Póker', 'Каре', 'Каре', 'Карэ', 'Vierling', 'चार एक जैसे'],
  'Straight flush': ['Escalera de color', 'Стрит-флеш', 'Стріт-флеш', 'Стрыт-флэш', 'Straight Flush', 'स्ट्रेट फ़्लश'],
};

const GREET = {
  morning: ['Buenos días', 'Доброе утро', 'Доброго ранку', 'Добрай раніцы', 'Guten Morgen', 'सुप्रभात'],
  afternoon: ['Buenas tardes', 'Добрый день', 'Добрий день', 'Добры дзень', 'Guten Tag', 'नमस्कार'],
  evening: ['Buenas tardes', 'Добрый вечер', 'Добрий вечір', 'Добры вечар', 'Guten Abend', 'शुभ संध्या'],
  night: ['Buenas noches', 'Доброй ночи', 'На добраніч', 'Дабранач', 'Gute Nacht', 'शुभ रात्रि'],
};
const W = (en, ...tr) => [en, tr]; // [English word, translations in ORDER]
const WORDS = {
  verified: W('verified apps', 'apps verificadas', 'проверенных приложений', 'перевірених застосунків', 'правераных праграм', 'geprüfte Apps', 'सत्यापित ऐप'),
  openWin: W('open windows', 'ventanas abiertas', 'открытых окон', 'відкритих вікон', 'адкрытых вокнаў', 'offene Fenster', 'खुली विंडो'),
  appsVerified: W('apps verified', 'apps verificadas', 'приложений проверено', 'застосунків перевірено', 'праграм праверана', 'Apps geprüft', 'ऐप सत्यापित'),
  running: W('running', 'en ejecución', 'запущено', 'запущено', 'запушчана', 'aktiv', 'चल रहे'),
  search: W('Search', 'Buscar', 'Поиск по', 'Пошук серед', 'Пошук сярод', 'Durchsuche', 'खोजें'),
  apps: W('apps', 'apps', 'приложениям', 'застосунків', 'праграм', 'Apps', 'ऐप'),
  installed: W('installed', 'instalados', 'установлено', 'встановлено', 'усталявана', 'installiert', 'इंस्टॉल'),
  of: W('of', 'de', 'из', 'з', 'з', 'von', 'में से'),
  onPc: W('installed on this PC', 'instaladas en este PC', 'установлено на этом ПК', 'встановлено на цьому ПК', 'усталявана на гэтым ПК', 'auf diesem PC installiert', 'इस PC पर इंस्टॉल'),
  opening: W('Opening', 'Abriendo', 'Открываю', 'Відкриваю', 'Адкрываю', 'Öffne', 'खुल रहा है'),
  playing: W('playing', 'jugando', 'играет', 'грає', 'гуляе', 'läuft', 'खेल रहे'),
  artwork: W('artwork from your local Steam library', 'imágenes de tu biblioteca local de Steam', 'обложки из локальной библиотеки Steam', 'обкладинки з локальної бібліотеки Steam', 'вокладкі з лакальнай бібліятэкі Steam', 'Bilder aus deiner lokalen Steam-Bibliothek', 'आपकी लोकल Steam लाइब्रेरी से चित्र'),
  feels: W('Feels', 'Sensación', 'Ощущается', 'Відчувається', 'Адчуваецца', 'Gefühlt', 'महसूस'),
  updated: W('Updated', 'Actualizado', 'Обновлено', 'Оновлено', 'Абноўлена', 'Aktualisiert', 'अपडेट'),
  folds: W('folds', 'se retira', 'пас', 'пас', 'пас', 'passt', 'फ़ोल्ड'),
  checks: W('checks', 'pasa', 'чек', 'чек', 'чэк', 'checkt', 'चेक'),
  calls: W('calls', 'iguala', 'колл', 'колл', 'кол', 'geht mit', 'कॉल'),
  raises: W('raises to', 'sube a', 'рейз до', 'рейз до', 'рэйз да', 'erhöht auf', 'बढ़ाया'),
  allin: W('goes all-in', 'va all-in', 'олл-ин', 'олл-ін', 'ол-ін', 'geht all-in', 'ऑल-इन'),
  wins: W('wins', 'gana', 'выигрывает', 'виграє', 'выйграе', 'gewinnt', 'जीता'),
  rebuys: W('rebuys', 'recompra', 'докупает', 'докуповує', 'дакупляе', 'kauft nach', 'फिर ख़रीदा'),
};

let LANG = 'en';
const idx = () => ORDER.indexOf(LANG);
const w = (k) => (idx() < 0 ? WORDS[k][0] : WORDS[k][1][idx()]);

const PATTERNS = [
  [/^Good (morning|afternoon|evening|night), (.+)$/, (m) => `${GREET[m[1]][idx()]}, ${m[2]}`],
  [/^(\d+) verified apps · (\d+) open windows$/, (m) => `${m[1]} ${w('verified')} · ${m[2]} ${w('openWin')}`],
  [/^(\d+) apps verified$/, (m) => `${m[1]} ${w('appsVerified')}`],
  [/^(\d+) running$/, (m) => `${m[1]} ${w('running')}`],
  [/^Search (\d+) apps…$/, (m) => `${w('search')} ${m[1]} ${w('apps')}…`],
  [/^(\d+) of (\d+) installed on this PC$/, (m) => `${m[1]} ${w('of')} ${m[2]} ${w('onPc')}`],
  [/^Opening (.+)…$/, (m) => `${w('opening')} ${m[1]}…`],
  [/^(\d+) installed( · (\d+) playing)? · artwork from your local Steam library$/, (m) => `${m[1]} ${w('installed')}${m[3] ? ` · ${m[3]} ${w('playing')}` : ''} · ${w('artwork')}`],
  [/^Paused · press ▶ to open (.+)$/, (m) => `${['En pausa · pulsa ▶ para abrir', 'Пауза · нажмите ▶, чтобы открыть', 'Пауза · натисніть ▶, щоб відкрити', 'Паўза · націсніце ▶, каб адкрыць', 'Pausiert · ▶ öffnet', 'रुका हुआ · खोलने के लिए ▶ दबाएँ'][idx()]} ${m[1]}`],
  [/^(\d+) h( (\d+) min)? played$/, (m) => `${m[1]} ${['h', 'ч', 'год', 'гадз', 'Std.', 'घं'][idx()]}${m[3] ? ` ${m[3]} ${['min', 'мин', 'хв', 'хв', 'Min.', 'मि'][idx()]}` : ''} ${['jugadas', 'в игре', 'у грі', 'у гульні', 'gespielt', 'खेला'][idx()]}`],
  [/^(\d+) min played$/, (m) => `${m[1]} ${['min jugados', 'мин в игре', 'хв у грі', 'хв у гульні', 'Min. gespielt', 'मि खेला'][idx()]}`],
  [/^News: (.+)$/, (m) => `${t('City news')}: ${m[1]}`],
  [/^Uninstall (.+)\?$/, (m) => `${t('Uninstall')} ${m[1]}?`],
  [/^Switch to (.+)$/, (m) => `${['Cambiar a', 'Перейти в', 'Перейти до', 'Перайсці ў', 'Wechseln zu', 'इस पर जाएँ:'][idx()]} ${m[1]}`],
  [/^Open (.+)$/, (m) => `${t('Open')} ${m[1]}`],
  [/^Remove (.+) from PurpleOS\?$/, (m) => `${['¿Quitar', 'Убрать', 'Прибрати', 'Прыбраць', 'Entfernen:', 'हटाएँ'][idx()]} ${m[1]}?`],
  [/^(\d+) more in your Steam library · hover a game to install it$/, (m) => `${m[1]} ${['más en tu biblioteca de Steam · pasa el ratón para instalar', 'ещё в вашей библиотеке Steam · наведите, чтобы скачать', 'ще у вашій бібліотеці Steam · наведіть, щоб завантажити', 'яшчэ ў вашай бібліятэцы Steam · навядзіце, каб спампаваць', 'weitere in deiner Steam-Bibliothek · zum Installieren darauf zeigen', 'और आपकी Steam लाइब्रेरी में · इंस्टॉल करने के लिए होवर करें'][idx()]}`],
  [/^(.+) didn't close\. Force close it\? Unsaved changes may be lost\.$/, (m) => `${m[1]}: ${['no se cerró. ¿Forzar cierre? Se pueden perder cambios.', 'не закрылось. Закрыть принудительно? Несохранённое может потеряться.', 'не закрився. Закрити примусово? Незбережене може втратитися.', 'не закрылася. Закрыць прымусова? Незахаванае можа страціцца.', 'wurde nicht geschlossen. Erzwingen? Ungespeichertes kann verloren gehen.', 'बंद नहीं हुआ। ज़बरदस्ती बंद करें? बिना सहेजा डेटा खो सकता है।'][idx()]}`],
  [/^Feels (.+)$/, (m) => `${w('feels')} ${m[1]}`],
  [/^Updated (.+?) · Open-Meteo$/, (m) => `${w('updated')} ${m[1]} · Open-Meteo`],
  [/^(\S+) (folds|checks)$/, (m) => `${m[1]} ${w(m[2])}`],
  [/^(\S+) calls (\d+)(.*)$/, (m) => `${m[1]} ${w('calls')} ${m[2]}${m[3]}`],
  [/^(\S+) raises to (\d+)$/, (m) => `${m[1]} ${w('raises')} ${m[2]}`],
  [/^(\S+) goes all-in (\d+)$/, (m) => `${m[1]} ${w('allin')} ${m[2]}`],
  [/^(\S+) rebuys (\d+)$/, (m) => `${m[1]} ${w('rebuys')} ${m[2]}`],
  [/^(\S+) wins (\d+)(.*)$/, (m) => `${m[1]} ${w('wins')} ${m[2]}${m[3].replace(/ — (.+)$/, (_, h) => ` — ${t(h)}`)}`],
  [/^Checkmate — (.+)$/, (m) => `${t('Checkmate')} — ${t(m[1])}`],
  [/^Your move · Check!$/, () => `${t('Your move')} · ${t('Check!')}`],
  [/^Stockfish · (.+)$/, (m) => `Stockfish · ${t(m[1])}`],
  [/^(Preflop|Flop|Turn|River): (.+)$/, (m) => `${t(m[1])}: ${m[2]}`],
  [/^(Call|Raise to) (\d+)$/, (m) => `${t(m[1])} ${m[2]}`],
  [/^(\d+) chips( · All-in)?$/, (m) => `${m[1]} ${t('chips')}${m[2] ? ` · ${t('All-in')}` : ''}`],
  [/^H:(\S+) {1,2}L:(\S+)$/, (m) => m[0]],
];

/** Translate one English UI string (returns it unchanged when there is no translation). */
export function t(s) {
  if (LANG === 'en' || !s) return s;
  const i = idx();
  const e = D[s];
  if (e) return e[i] || s;
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(s);
    if (m) return fn(m);
  }
  return s;
}

// ---- live DOM translation ---------------------------------------------------------
const ATTRS = ['title', 'placeholder', 'aria-label'];
function translateText(node) {
  const v = node.nodeValue;
  const k = v.trim();
  if (!k || k.length > 400 || !/[A-Za-z]/.test(k)) return;
  const tr = t(k);
  if (tr !== k) node.nodeValue = v.replace(k, tr);
}
function translateEl(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute && el.getAttribute(a);
    if (v && /[A-Za-z]/.test(v)) { const tr = t(v.trim()); if (tr !== v.trim()) el.setAttribute(a, tr); }
  }
}
function walk(root) {
  if (root.nodeType === 3) { translateText(root); return; }
  if (root.nodeType !== 1 || root.closest?.('[data-no-i18n]')) return;
  translateEl(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === 3) { if (!n.parentElement?.closest('[data-no-i18n]')) translateText(n); } else translateEl(n);
  }
}
let observer = null;
export function setLanguage(lang) {
  const next = LOCALES[lang] ? lang : 'en';
  if (next === LANG && observer) return;
  LANG = next;
  document.documentElement.lang = LANG;
  if (LANG === 'en') return; // switching back to English reloads the window (see main process)
  walk(document.body);
  if (!observer) {
    observer = new MutationObserver((muts) => {
      if (LANG === 'en') return;
      for (const m of muts) {
        if (m.type === 'characterData') translateText(m.target);
        else if (m.type === 'attributes') translateEl(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
}
export const currentLocale = () => LOCALES[LANG] || 'en-GB';
