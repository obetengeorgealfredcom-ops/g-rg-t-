import {
  ExternalLink,
  Globe,
  LocateFixed,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NearbyPerson } from '../types';
import {
  WorldPlaceResult,
  buildMapLink,
  formatDistanceLabel,
  searchWorldLocations,
} from '../utils/deviceMedia';
import { TrustBadge } from './TrustBadge';

interface NearbyPeopleModalProps {
  currentStreet: string;
  people: NearbyPerson[];
  gpsActive: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
  gpsInfo?: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    fullAddress: string;
    city: string;
    country: string;
  } | null;
  onDetectGps: () => void;
  onStartCall: (
    type: 'voice' | 'video',
    name: string,
    avatarUrl?: string,
    trustScore?: number,
    phoneNumber?: string
  ) => void;
  onOpenChatWithPerson: (person: NearbyPerson) => void;
  onAddNeighbor: (payload: {
    name: string;
    skill: string;
    phoneNumber?: string;
    street?: string;
    lat?: number;
    lng?: number;
  }) => void;
  onClose: () => void;
}

export function NearbyPeopleModal({
  currentStreet,
  people,
  gpsActive,
  gpsLoading,
  gpsError,
  gpsInfo,
  onDetectGps,
  onStartCall,
  onOpenChatWithPerson,
  onAddNeighbor,
  onClose,
}: NearbyPeopleModalProps) {
  const [search, setSearch] = useState('');
  const [maxKm, setMaxKm] = useState<number>(99999);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSkill, setNewSkill] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [personLocQuery, setPersonLocQuery] = useState('');
  const [personLocResults, setPersonLocResults] = useState<WorldPlaceResult[]>([]);
  const [selectedPersonPlace, setSelectedPersonPlace] =
    useState<WorldPlaceResult | null>(null);

  useEffect(() => {
    const q = personLocQuery.trim();
    if (!showAddForm || q.length < 2) {
      setPersonLocResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const results = await searchWorldLocations(q);
      if (!cancelled) setPersonLocResults(results);
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [personLocQuery, showAddForm]);

  const filtered = people.filter((p) => {
    if (onlineOnly && !p.online) return false;
    if (maxKm < 99999 && p.distanceKm > maxKm) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.skill.toLowerCase().includes(q) ||
      p.street.toLowerCase().includes(q)
    );
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddNeighbor({
      name: newName.trim(),
      skill: newSkill.trim() || 'Street Neighbor & Helper',
      phoneNumber: newPhone.trim() || undefined,
      street: selectedPersonPlace?.streetLabel || personLocQuery.trim() || undefined,
      lat: selectedPersonPlace?.lat,
      lng: selectedPersonPlace?.lng,
    });
    setNewName('');
    setNewSkill('');
    setNewPhone('');
    setPersonLocQuery('');
    setPersonLocResults([]);
    setSelectedPersonPlace(null);
    setShowAddForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Find Someone Worldwide or Close to You"
    >
      <div className="bg-white dark:bg-[#16191B] w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] flex flex-col">
        <div className="w-10 h-1.5 bg-black/15 dark:bg-white/20 rounded-full mx-auto sm:hidden shrink-0" />

        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-lg font-extrabold">
              Connect &amp; Real Locations 📍
            </h3>
            <p className="text-xs text-[#555555] dark:text-[#A1A1AA]">
              {gpsActive && gpsInfo
                ? `GPS Active (±${gpsInfo.accuracyMeters}m) · ${currentStreet} (${gpsInfo.lat.toFixed(4)}, ${gpsInfo.lng.toFixed(4)})`
                : `Area: ${currentStreet} · Tap Use My GPS Location`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close nearby finder"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* GPS & Add Person Row */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onDetectGps}
            disabled={gpsLoading}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              gpsActive
                ? 'bg-[#0A7A42] text-white'
                : 'bg-[#FFC700] text-[#111111]'
            }`}
          >
            <LocateFixed className="w-4 h-4 shrink-0" />
            <span>
              {gpsLoading
                ? 'Detecting GPS...'
                : gpsActive
                  ? 'GPS Radar Active ✓'
                  : 'Use My GPS Location'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] border border-black/10 dark:border-white/10 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#0A7A42]" />
            <span>Connect Someone</span>
          </button>
        </div>

        {gpsError && (
          <p className="text-[11px] font-semibold text-[#C62828] dark:text-[#F87171] bg-[#C62828]/10 px-3 py-2 rounded-xl shrink-0">
            {gpsError}
          </p>
        )}

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3.5 space-y-2.5 shrink-0 border border-black/8 dark:border-white/10"
          >
            <p className="text-xs font-extrabold flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#0A7A42]" />
              <span>Save Person &amp; Their Real World Location</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name (e.g. Musa Bike)"
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs"
              />
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Can help with (e.g. Delivery)"
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <input
                type="search"
                value={personLocQuery}
                onChange={(e) => {
                  setPersonLocQuery(e.target.value);
                  setSelectedPersonPlace(null);
                }}
                placeholder="Search person's street or city anywhere in world..."
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs"
              />
              {selectedPersonPlace && (
                <p className="text-[11px] font-bold text-[#0A7A42] px-1">
                  ✓ Real Location: {selectedPersonPlace.streetLabel} (
                  {selectedPersonPlace.lat.toFixed(4)}, {selectedPersonPlace.lng.toFixed(4)})
                </p>
              )}
              {personLocResults.length > 0 && !selectedPersonPlace && (
                <div className="max-h-32 overflow-y-auto space-y-1 bg-white dark:bg-[#16191B] p-1.5 rounded-xl border border-black/10">
                  {personLocResults.slice(0, 4).map((place, idx) => (
                    <button
                      key={`${place.lat}-${place.lng}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedPersonPlace(place);
                        setPersonLocQuery(place.streetLabel);
                        setPersonLocResults([]);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#E8F5E9] dark:hover:bg-[#0A7A42]/20 text-[11px] cursor-pointer"
                    >
                      <span className="font-extrabold block truncate">
                        {place.streetLabel}
                      </span>
                      <span className="text-[10px] text-[#666666] dark:text-[#A1A1AA] truncate block">
                        {place.fullAddress}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone number (optional)"
                className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 text-xs"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0A7A42] text-white text-xs font-bold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {/* Search & Radius Filter */}
        <div className="space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, skill, street, or city..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-[#F5F5F5] dark:bg-[#22262A] text-xs focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setOnlineOnly((v) => !v)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                onlineOnly
                  ? 'bg-[#FFC700] text-[#111111]'
                  : 'bg-[#F5F5F5] dark:bg-[#22262A] text-[#555555] dark:text-[#A1A1AA]'
              }`}
            >
              {onlineOnly ? 'Online Now ✓' : 'Online Now'}
            </button>
            {[
              { label: 'Worldwide (All)', value: 99999 },
              { label: 'Under 500m', value: 0.6 },
              { label: 'Under 1km', value: 1 },
              { label: 'Under 2km', value: 2 },
              { label: 'Under 10km', value: 10 },
            ].map((rad) => (
              <button
                key={rad.label}
                type="button"
                onClick={() => setMaxKm(rad.value)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  maxKm === rad.value
                    ? 'bg-[#0A7A42] text-white'
                    : 'bg-[#F5F5F5] dark:bg-[#22262A] text-[#555555] dark:text-[#A1A1AA]'
                }`}
              >
                {rad.label}
              </button>
            ))}
          </div>
        </div>

        {/* People List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#666666] dark:text-[#A1A1AA] space-y-2">
              <p>
                {people.length === 0
                  ? 'Activate GPS or search your street to see nearby people and connect with anyone worldwide.'
                  : 'No one matches this radius yet. Switch to "Worldwide (All)" or Connect Someone above.'}
              </p>
            </div>
          ) : (
            filtered.map((person) => (
              <div
                key={person.id}
                className="bg-[#F5F5F5] dark:bg-[#22262A] rounded-2xl p-3.5 space-y-2.5 border border-black/5 dark:border-white/8"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      {person.avatarUrl ? (
                        <img
                          src={person.avatarUrl}
                          alt={person.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-black/10"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#0A7A42] text-white font-bold flex items-center justify-center text-sm">
                          {person.initials}
                        </div>
                      )}
                      {person.online && (
                        <span
                          title="Online now"
                          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#0A7A42] border-2 border-white dark:border-[#22262A]"
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-sm truncate">
                          {person.name}
                        </span>
                        <TrustBadge score={person.trustScore} compact />
                      </div>
                      <p className="text-xs font-semibold text-[#0A7A42] dark:text-[#34D399] truncate">
                        {person.skill}
                      </p>
                      <div className="text-[11px] text-[#555555] dark:text-[#A1A1AA] flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0 text-[#0A7A42]" />
                          <span>
                            {person.street} · {formatDistanceLabel(person.distanceKm)}
                          </span>
                        </span>
                        <a
                          href={buildMapLink(person.lat, person.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-bold text-[#0A7A42] dark:text-[#34D399] underline"
                        >
                          <span>See Location</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartCall(
                        'voice',
                        person.name,
                        person.avatarUrl,
                        person.trustScore,
                        person.phoneNumber
                      );
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#0A7A42] hover:bg-[#075D32] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Voice Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartCall(
                        'video',
                        person.name,
                        person.avatarUrl,
                        person.trustScore,
                        person.phoneNumber
                      );
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#FFC700] text-[#111111] text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5 shrink-0" />
                    <span>Video Call</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChatWithPerson(person);
                    }}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#16191B] border border-black/10 dark:border-white/10 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#0A7A42] shrink-0" />
                    <span>Voice Note</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
