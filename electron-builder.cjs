const url=process.env.QUIZ_UPDATE_URL;
if(url && !/^https:\/\/[^/]+\//.test(url)) throw Error('Укажите HTTPS-адрес каталога обновлений');
const local=process.env.QUIZ_LOCAL_MAC==='1';
if(local && (url || process.platform!=='darwin')) throw Error('Локальная сборка предназначена для этого Mac');
module.exports={
  ...(local && {
    extraMetadata:{quizSource:{path:__dirname,ino:require('node:fs').statSync(__dirname).ino}},
    extraResources:[{from:'desktop/local-update.cjs',to:'local-update.cjs'},{from:'pack.cjs',to:'pack.cjs'}]
  }),
  appId:'local.elki.quiz',
  productName:'ElkiQuiz',
  directories:{output:'release/${version}/desktop'},
  artifactName:'elki-quiz-${version}-${os}-${arch}.${ext}',
  files:['desktop/start.html','desktop/*.cjs','!desktop/prepare.cjs','!desktop/local-update.cjs','index.html','game.js','phones.js','audience.js','app.js',
    'questions.js','style.css','server.cjs','phone.html','assets/**/*','release-info.json','package.json'],
  npmRebuild:false,
  forceCodeSigning:!!url,
  publish:url?[{provider:'generic',url}]:null,
  mac:{icon:'desktop/icons/icon.icns',target:['dmg','zip'],category:'public.app-category.games',hardenedRuntime:true,
    extendInfo:{CFBundleDisplayName:'Ёлки-квиз',NSLocalNetworkUsageDescription:'Подключение игроков по QR-коду в локальной сети.'},
    ...(!url && !process.env.CSC_LINK?{identity:null}:{})},
  toolsets:{nsis:'1.2.1'},
  win:{icon:'desktop/icons/icon.ico',target:[{target:'nsis',arch:['x64']}]},
  nsis:{installerIcon:'desktop/icons/icon.ico',uninstallerIcon:'desktop/icons/icon.ico',
    oneClick:false,allowToChangeInstallationDirectory:true,deleteAppDataOnUninstall:false}
};
