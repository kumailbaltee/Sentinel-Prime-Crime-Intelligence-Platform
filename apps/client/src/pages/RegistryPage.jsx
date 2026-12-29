import React, { useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import RegistryStats from '../components/registry/RegistryStats';
import AdvancedSearchBar from '../components/registry/AdvancedSearchBar';
import CriminalsList from '../components/registry/CriminalsList';
import CriminalProfile from '../components/registry/CriminalProfile';
import { FileSearch } from 'lucide-react';

export default function RegistryPage() {
    const [filters, setFilters] = useState({});
    const [selectedCriminalId, setSelectedCriminalId] = useState(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '24px' }}>
                    <div style={{ maxWidth: 1280, margin: '0 auto' }}>

                        {/* Header */}
                        <div className="mb-6">
                            <div className="flex items-center gap-2 mb-1">
                                <FileSearch size={16} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 18, color: 'var(--text-primary)', letterSpacing: '0.06em' }}
                                >
                                    CRIMINAL INTELLIGENCE REGISTRY
                                </h1>
                            </div>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                Comprehensive national database of criminal records and history
                            </p>
                        </div>

                        <RegistryStats refreshTrigger={refreshTrigger} />
                        <div className="mt-4">
                            <AdvancedSearchBar onSearch={setFilters} />
                        </div>
                        <div className="mt-4">
                            <CriminalsList
                                filters={filters}
                                onSelect={id => setSelectedCriminalId(id)}
                                refreshTrigger={refreshTrigger}
                                onUpdate={() => setRefreshTrigger(p => p + 1)}
                            />
                        </div>
                    </div>
                </main>

                {/* Slide-over profile panel */}
                <div
                    className={`fixed inset-y-0 right-0 flex flex-col z-40 transition-transform duration-300 ease-in-out ${selectedCriminalId ? 'translate-x-0' : 'translate-x-full'}`}
                    style={{
                        width: '100%',
                        maxWidth: 600,
                        background: 'var(--bg-card)',
                        borderLeft: '1px solid var(--border)',
                        boxShadow: '-20px 0 50px rgba(15, 23, 42, 0.12)',
                    }}
                >
                    {selectedCriminalId && (
                        <CriminalProfile
                            criminalId={selectedCriminalId}
                            onClose={() => setSelectedCriminalId(null)}
                            onUpdate={() => setRefreshTrigger(p => p + 1)}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
