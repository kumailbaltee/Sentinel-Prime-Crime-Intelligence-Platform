import React, { useState } from 'react';
import Sidebar from '../components/dashboard/Sidebar';
import Navbar from '../components/dashboard/Navbar';
import OffenderList from '../components/profiler/OffenderList';
import OffenderDetail from '../components/profiler/OffenderDetail';
import { UserSearch } from 'lucide-react';

export default function ProfilerPage() {
    const [selectedOffenderId, setSelectedOffenderId] = useState(null);

    return (
        <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
            <Sidebar />
            <div className="flex-1 flex flex-col min-w-0">
                <Navbar />
                <main className="flex-1 overflow-hidden flex flex-col md:flex-row">

                    {/* Left panel — offender list */}
                    <div
                        className="w-full md:w-80 flex flex-col flex-shrink-0"
                        style={{
                            background: 'var(--bg-secondary)',
                            borderRight: '1px solid var(--border)',
                        }}
                    >
                        <div
                            className="px-5 py-4 flex-shrink-0"
                            style={{ borderBottom: '1px solid var(--border)' }}
                        >
                            <div className="flex items-center gap-2 mb-1">
                                <UserSearch size={14} style={{ color: 'var(--accent)' }} />
                                <h1
                                    className="font-display font-bold"
                                    style={{ fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}
                                >
                                    Criminal Profiler
                                </h1>
                            </div>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                Select an offender to view risk profile
                            </p>
                        </div>
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            <OffenderList
                                onSelect={id => setSelectedOffenderId(id)}
                                selectedId={selectedOffenderId}
                            />
                        </div>
                    </div>

                    {/* Right panel — detail */}
                    <div
                        className="flex-1 overflow-y-auto custom-scrollbar"
                        style={{ background: 'var(--bg-primary)', padding: '24px' }}
                    >
                        {selectedOffenderId ? (
                            <OffenderDetail
                                offenderId={selectedOffenderId}
                                onUpdate={() => setSelectedOffenderId(selectedOffenderId)}
                            />
                        ) : (
                            <div
                                className="flex flex-col items-center justify-center h-full"
                                style={{ minHeight: 400 }}
                            >
                                <div
                                    className="flex items-center justify-center mb-4"
                                    style={{
                                        width: 60, height: 60,
                                        background: 'var(--accent-soft)',
                                        border: '1px solid var(--accent-soft)',
                                        borderRadius: 12,
                                    }}
                                >
                                    <UserSearch size={26} style={{ color: 'var(--accent-border)' }} />
                                </div>
                                <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' }}>
                                    Select an offender from the list<br />to view their behavior profile
                                </p>
                            </div>
                        )}
                    </div>
                </main>
            </div>
        </div>
    );
}
