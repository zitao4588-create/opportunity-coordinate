export const themeKey = 'opportunity-coordinate:theme:v1';

// Apply the saved edition before first paint. New visitors see the light photograph.
export const themeInit = `try{if(localStorage.getItem('${themeKey}')==='dark')document.documentElement.dataset.theme='dark'}catch{}`;
