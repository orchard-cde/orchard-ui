'use client';

import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import { TreePine, Sprout, Hexagon, Vault } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DRAWER_WIDTH } from './TopBar';

const NAV_ITEMS = [
  { label: 'Groves', href: '/groves', icon: <TreePine /> },
  { label: 'Nursery', href: '/nursery', icon: <Sprout /> },
  { label: 'Apiary', href: '/apiary', icon: <Hexagon /> },
  { label: 'Knothole', href: '/secrets', icon: <Vault />, tooltip: 'Secrets' },
];

export default function NavSidebar() {
  const pathname = usePathname();

  return (
    <Drawer
      variant="permanent"
      sx={{
        width: DRAWER_WIDTH,
        flexShrink: 0,
        '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
      }}
    >
      <Toolbar />
      <List>
        {NAV_ITEMS.map((item) => (
          <ListItem key={item.href} disablePadding>
            <Tooltip title={item.tooltip ?? ''} placement="right" describeChild>
              <ListItemButton
                component={Link}
                href={item.href}
                selected={pathname.startsWith(item.href)}
              >
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </Tooltip>
          </ListItem>
        ))}
      </List>
    </Drawer>
  );
}
