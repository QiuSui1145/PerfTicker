import { AppPlugin } from '@grafana/data';
import { RootPage } from './components/RootPage';
import { ConfigPage } from './components/ConfigPage';
import { PluginJsonData } from './types';

export const plugin = new AppPlugin<PluginJsonData>()
  .setRootPage(RootPage)
  .addConfigPage({
    title: '默认配置',
    icon: 'cog',
    body: ConfigPage,
    id: 'config',
  });
