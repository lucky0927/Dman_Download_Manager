import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NewDownloadPage } from '../src/pages/NewDownload';
import { SupportedSitesPage } from '../src/pages/SupportedSites';
import { SoftwarePage } from '../src/pages/Software';
import { GamesPage } from '../src/pages/Games';
import { useAppStatusStore } from '../src/store/useAppStatusStore';
import { useDownloadsStore } from '../src/store/useDownloadsStore';

beforeEach(() => {
  useDownloadsStore.setState({downloads:[],isLoading:false,error:null,initialized:true});
  useAppStatusStore.setState({storageInfo:{downloadDir:'/tmp/fixture-downloads',freeSpaceBytes:1000000,totalSpaceBytes:2000000}});
});
afterEach(()=>vi.restoreAllMocks());

describe('Phase 05A truthful submission results', () => {
  it('displays a returned failed record as an error and preserves the populated form', async () => {
    const original = window.electronAPI!.addDownload;
    vi.spyOn(window.electronAPI!,'addDownload').mockImplementation(async input => ({...await original(input),status:'failed',errorMessage:'Engine unavailable'}));
    render(<NewDownloadPage />);
    fireEvent.change(screen.getByLabelText(/Download Source URL/),{target:{value:'https://example.test/release.zip'}});
    fireEvent.change(screen.getByLabelText(/Custom Filename/),{target:{value:'keep-my-name.zip'}});
    fireEvent.click(screen.getByRole('button',{name:'Start Download'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Engine unavailable');
    expect(screen.getByLabelText(/Download Source URL/)).toHaveValue('https://example.test/release.zip');
    expect(screen.getByLabelText(/Custom Filename/)).toHaveValue('keep-my-name.zip');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it.each(['queued','waiting'] as const)('reports an accepted %s record without claiming it started',async status=>{
    const original=window.electronAPI!.addDownload;
    vi.spyOn(window.electronAPI!,'addDownload').mockImplementation(async input=>({...await original(input),status}));
    render(<NewDownloadPage/>);
    fireEvent.change(screen.getByLabelText(/Download Source URL/),{target:{value:'https://example.test/release.zip'}});
    fireEvent.click(screen.getByRole('button',{name:'Start Download'}));
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent(/queued and waiting to start/));
    expect(screen.getByRole('status')).not.toHaveTextContent(/started and synced/);
  });

  it('retains values and displays a rejected IPC request',async()=>{
    vi.spyOn(window.electronAPI!,'addDownload').mockRejectedValue(new Error('IPC request failed'));
    render(<NewDownloadPage/>);
    fireEvent.change(screen.getByLabelText(/Download Source URL/),{target:{value:'https://example.test/release.zip'}});
    fireEvent.click(screen.getByRole('button',{name:'Start Download'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('IPC request failed');
    expect(screen.getByLabelText(/Download Source URL/)).toHaveValue('https://example.test/release.zip');
  });

  it('clears a previous success notice when the next submission fails', async () => {
    const original=window.electronAPI!.addDownload;let failed=false;
    vi.spyOn(window.electronAPI!,'addDownload').mockImplementation(async input=>({
      ...await original(input),status:failed ? 'failed' : 'queued',errorMessage:failed ? 'Second submission failed' : null,
    }));
    render(<NewDownloadPage/>);
    const url=screen.getByLabelText(/Download Source URL/);
    fireEvent.change(url,{target:{value:'https://example.test/first.zip'}});
    fireEvent.click(screen.getByRole('button',{name:'Start Download'}));
    expect(await screen.findByRole('status')).toHaveTextContent('queued');
    await waitFor(()=>expect(screen.getByRole('button',{name:'Start Download'})).not.toBeDisabled());
    failed=true;fireEvent.change(url,{target:{value:'https://example.test/second.zip'}});
    fireEvent.click(screen.getByRole('button',{name:'Start Download'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Second submission failed');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders accurate catalogue/provider details without unsupported scores, versions or extraction claims',()=>{
    render(<SupportedSitesPage/>);
    expect(screen.getByText('Wikimedia Commons')).toBeInTheDocument();
    expect(screen.queryByText('Metadata Extraction')).not.toBeInTheDocument();
    render(<SoftwarePage/>);
    expect(screen.getByText('Visual Studio Code')).toBeInTheDocument();
    expect(screen.queryByText('v1.96.x')).not.toBeInTheDocument();
    render(<GamesPage/>);
    expect(screen.getByText('0 A.D. Empires Ascendant')).toBeInTheDocument();
    expect(screen.queryByText('9.4/10')).not.toBeInTheDocument();
  });
});
