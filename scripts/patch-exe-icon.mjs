import path from 'path';
import { fileURLToPath } from 'url';
import { rcedit } from 'rcedit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconPath = path.join(__dirname, '..', 'assets', 'icon.ico');
const exePath = 'C:\\Users\\sandr\\Desktop\\Dinaco Boost\\Dinaco Boost.exe';

console.log('Patching exe icon:', exePath);
await rcedit(exePath, {
  icon: iconPath,
  'version-string': {
    ProductName: 'Dinaco Boost',
    FileDescription: 'Dinaco Boost',
    CompanyName: 'Dinaco',
    InternalName: 'Dinaco Boost',
    OriginalFilename: 'Dinaco Boost.exe',
  },
  'file-version': '1.1.0',
  'product-version': '1.1.0',
});
console.log('Successfully embedded Dinaco Boost icon and metadata!');
