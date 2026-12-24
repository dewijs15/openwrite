import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { StartScreen } from '../../components/StartScreen';
import { useAppStore } from '../../store/useAppStore';
import { createDefaultPackage } from '../defaults';
import { listDocuments, resetDatabaseForTests, saveDocumentToLibrary } from '../storage';

beforeEach(async () => {
  await resetDatabaseForTests();
  useAppStore.setState({
    startScreenOpen: true,
    startScreenSection: 'home',
    recentDocs: [],
    customTemplates: [],
    modal: null,
    fileMenuOpen: false,
    docId: null,
    name: 'Welkom — OpenWrite.wrdpro',
    dirty: false,
    saveStatus: 'saved',
  });
});

afterEach(() => {
  cleanup();
  useAppStore.setState({ startScreenOpen: false });
});

describe('Startscherm', () => {
  it('toont recente bestanden en opent een bestand als je erop klikt', async () => {
    const pkg = createDefaultPackage('Rapport.wrdpro', {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hallo startscherm' }] }],
    });
    await saveDocumentToLibrary('doc-start', 'Rapport.wrdpro', pkg);
    useAppStore.setState({ recentDocs: await listDocuments() });

    render(<StartScreen />);

    expect(screen.getByText('Welkom terug')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Rapport')).toBeTruthy());
    expect(screen.getByText(/Bewerkt .* · 2 woorden/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nieuw leeg document/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Bestand openen/ })).toBeTruthy();

    fireEvent.click(screen.getByTitle('Rapport.wrdpro openen'));

    await waitFor(() => expect(useAppStore.getState().startScreenOpen).toBe(false));
    expect(useAppStore.getState().name).toBe('Rapport.wrdpro');
    expect(useAppStore.getState().docId).toBe('doc-start');
    expect(JSON.stringify(useAppStore.getState().doc)).toContain('Hallo startscherm');
  });

  it('toont de lege toestand en schakelt tussen start en sjablonen', async () => {
    render(<StartScreen />);

    expect(screen.getByText('Begin met schrijven')).toBeTruthy();
    expect(screen.getByText('Nog geen bestanden')).toBeTruthy();

    // Naar het sjablonenaanbod.
    fireEvent.click(screen.getByRole('button', { name: 'Sjablonen' }));
    expect(useAppStore.getState().startScreenSection).toBe('templates');
    expect(screen.getByPlaceholderText('Sjabloon zoeken…')).toBeTruthy();
    expect(screen.getByText('Zakelijk rapport')).toBeTruthy();
    expect(screen.getByText('Curriculum vitae')).toBeTruthy();

    // Terug naar het startoverzicht.
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(useAppStore.getState().startScreenSection).toBe('home');
    expect(screen.getByText('Nog geen bestanden')).toBeTruthy();
  });

  it('maakt met de knop Nieuw leeg document een nieuw bestand aan en sluit het startscherm', async () => {
    render(<StartScreen />);

    fireEvent.click(screen.getByRole('button', { name: /Nieuw leeg document/ }));

    await waitFor(() => expect(useAppStore.getState().name).toBe('Nieuw document 1.wrdpro'));
    expect(useAppStore.getState().startScreenOpen).toBe(false);
    expect(useAppStore.getState().docId).toBeTruthy();
    expect(useAppStore.getState().dirty).toBe(false);
    expect((await listDocuments()).map((d) => d.name)).toContain('Nieuw document 1.wrdpro');
  });

  it('opent vanuit het startscherm een sjabloon als nieuw document', async () => {
    render(<StartScreen />);

    fireEvent.click(screen.getByRole('button', { name: /Sjablonen kiezen/ }));
    expect(useAppStore.getState().startScreenSection).toBe('templates');

    // Sjabloonkaart in de galerij (titel-attribuut).
    fireEvent.click(screen.getByTitle('Sjabloon Factuur gebruiken'));

    await waitFor(() => expect(useAppStore.getState().startScreenOpen).toBe(false));
    expect(useAppStore.getState().name).toMatch(/^Factuur\./i);
    expect(JSON.stringify(useAppStore.getState().doc)).toContain('FACTUUR');
  });
});
