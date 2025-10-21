import { useState, useEffect, useRef } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface AddressSuggestion {
  displayName: string;
  shortAddress: string;
  lat: string;
  lon: string;
}

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  testId?: string;
}

export function AddressAutocomplete({
  value,
  onChange,
  placeholder = "Enter address",
  className,
  disabled,
  testId = "input-address-autocomplete",
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const searchAddresses = async (query: string) => {
    if (!query || query.trim().length < 3) {
      setSuggestions([]);
      setIsLoading(false);
      setIsOpen(false);
      return;
    }

    try {
      setIsLoading(true);
      const params = new URLSearchParams({
        q: query,
        limit: "15",
      });
      const response = await fetch(`/api/addresses/search?${params}`);
      if (response.ok) {
        const data = await response.json();
        
        // Remove duplicates based on shortAddress
        const seen = new Set<string>();
        const uniqueSuggestions = data.filter((suggestion: AddressSuggestion) => {
          if (seen.has(suggestion.shortAddress)) {
            return false;
          }
          seen.add(suggestion.shortAddress);
          return true;
        });
        
        setSuggestions(uniqueSuggestions);
        setIsOpen(uniqueSuggestions.length > 0);
      } else {
        setSuggestions([]);
        setIsOpen(false);
      }
    } catch (error) {
      console.error("Error searching addresses:", error);
      setSuggestions([]);
      setIsOpen(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (newValue: string) => {
    setInputValue(newValue);
    onChange(newValue);

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new debounced timer (500ms delay)
    debounceTimerRef.current = setTimeout(() => {
      searchAddresses(newValue);
    }, 500);
  };

  const handleSelectSuggestion = (suggestion: AddressSuggestion) => {
    setInputValue(suggestion.shortAddress);
    onChange(suggestion.shortAddress);
    setSuggestions([]);
    setIsOpen(false);
  };

  const handleFocus = () => {
    if (suggestions.length > 0) {
      setIsOpen(true);
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <div className="relative">
          <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={handleFocus}
            placeholder={placeholder}
            className={cn("pl-9 pr-9", className)}
            disabled={disabled}
            data-testid={testId}
          />
          {isLoading && (
            <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
          )}
        </div>
      </PopoverTrigger>
      <PopoverContent 
        className="w-[var(--radix-popover-trigger-width)] p-0" 
        align="start"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onWheel={(e) => {
          e.stopPropagation();
        }}
      >
        <div 
          className="max-h-80 overflow-y-auto"
          style={{ overscrollBehavior: 'contain' }}
        >
          {suggestions.length > 0 ? (
            suggestions.map((suggestion, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleSelectSuggestion(suggestion)}
                className="w-full px-3 py-2 text-left text-sm hover-elevate active-elevate-2 border-b last:border-b-0"
                data-testid={`address-suggestion-${index}`}
              >
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                  <span className="line-clamp-2">{suggestion.shortAddress}</span>
                </div>
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-muted-foreground">
              No suggestions found
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
